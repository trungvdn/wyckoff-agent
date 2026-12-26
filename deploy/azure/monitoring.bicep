// Giám sát Mamola trên Azure (lộ trình ra mắt 1.4, docs/monitoring.md).
// Dựng trong resource group của VM (rg-wyckoff-staging):
//   Log Analytics có trần ngày, Application Insights giữ 90 ngày, Action group (email, app Azure, Telegram qua Logic App),
//   6 metric alert (VM, Postgres, lỗi 5xx), 4 log alert (độ trễ nhóm paper, chạm trần dung lượng, job lỗi hoặc trễ,
//   chi phí LLM), ngân sách tháng (khi đặt monthlyBudgetUsd), Portal Dashboard, Workbook "Sức khỏe hệ thống" và
//   "Hành vi người dùng".
// Triển khai: docs/monitoring.md#triển-khai. Mọi tên tài nguyên cố định nên chạy lại là cập nhật, không tạo bản mới.

@description('Vùng của tài nguyên giám sát; mặc định theo resource group')
param location string = resourceGroup().location

@description('Tên VM chạy api, web (docker-compose.azure.yml)')
param vmName string = 'wyckoff-vm'

@description('Tên Azure Database for PostgreSQL Flexible Server')
param postgresServerName string

@description('Email nhận cảnh báo; cũng là tài khoản nhận thông báo đẩy của app Azure trên điện thoại')
param alertEmail string

@description('Chat ID Telegram của người trực (không bí mật). Để trống thì không dựng Logic App')
param telegramChatId string = ''

@secure()
@description('Token bot Telegram (Key Vault telegram-bot-token). Để trống thì không dựng Logic App')
param telegramBotToken string = ''

@description('Trần dung lượng ghi mỗi ngày (GB). 0,13 x 31 ngày giữ dưới 4 GB/tháng, trong 5 GB miễn phí')
param dailyCapGb string = '0.13'

@description('Số ngày giữ dữ liệu; Application Insights miễn phí tới 90 ngày, đủ cho cohort D30')
param retentionDays int = 90

@description('Trần chi phí LLM mỗi ngày (USD), bằng WYCKOFF_LLM_DAILY_BUDGET_USD trên VM; cảnh báo khi đạt 80%')
param llmDailyBudgetUsd string = '1'

@description('Ngân sách mỗi tháng của resource group (USD); 0 thì không tạo. Báo khi chi thật đạt 80%, dự báo vượt 100%')
param monthlyBudgetUsd int = 0

@description('Ngày bắt đầu ngân sách, ngày 1 của tháng hiện tại (Azure yêu cầu ngày đầu tháng)')
param budgetStartDate string = utcNow('yyyy-MM-01')

var prefix = 'mamola'
var useTelegram = !empty(telegramChatId) && !empty(telegramBotToken)
var vmId = resourceId('Microsoft.Compute/virtualMachines', vmName)
var pgId = resourceId('Microsoft.DBforPostgreSQL/flexibleServers', postgresServerName)

resource workspace 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: 'log-${prefix}'
  location: location
  properties: {
    sku: { name: 'PerGB2018' }
    retentionInDays: retentionDays
    workspaceCapping: { dailyQuotaGb: json(dailyCapGb) }
  }
}

resource appInsights 'Microsoft.Insights/components@2020-02-02' = {
  name: 'appi-${prefix}'
  location: location
  kind: 'web'
  properties: {
    Application_Type: 'web'
    WorkspaceResourceId: workspace.id
    IngestionMode: 'LogAnalytics'
    RetentionInDays: retentionDays
    DisableIpMasking: false          // Azure bỏ IP; server cũng không gửi IP (wyckoff/telemetry.py)
    publicNetworkAccessForIngestion: 'Enabled'
    publicNetworkAccessForQuery: 'Enabled'
  }
}

// Telegram không hiểu JSON cảnh báo của Azure: Logic App đọc phần essentials rồi gọi sendMessage.
// Token nằm trong tham số securestring của Logic App, đầu vào bước gọi Telegram ẩn khỏi lịch sử chạy.
resource telegram 'Microsoft.Logic/workflows@2019-05-01' = if (useTelegram) {
  name: 'logic-${prefix}-telegram'
  location: location
  properties: {
    state: 'Enabled'
    parameters: {
      botToken: { value: telegramBotToken }
      chatId: { value: telegramChatId }
    }
    definition: {
      '$schema': 'https://schema.management.azure.com/providers/Microsoft.Logic/schemas/2016-06-01/workflowdefinition.json#'
      contentVersion: '1.0.0.0'
      parameters: {
        botToken: { type: 'securestring' }
        chatId: { type: 'string' }
      }
      triggers: {
        manual: {
          type: 'Request'
          kind: 'Http'
          inputs: { schema: {} }
        }
      }
      actions: {
        gui_telegram: {
          type: 'Http'
          runAfter: {}
          inputs: {
            method: 'POST'
            uri: '@{concat(\'https://api.telegram.org/bot\', parameters(\'botToken\'), \'/sendMessage\')}'
            headers: { 'Content-Type': 'application/json' }
            body: {
              chat_id: '@parameters(\'chatId\')'
              text: '@{if(equals(triggerBody()?[\'data\']?[\'essentials\']?[\'monitorCondition\'], \'Resolved\'), \'✅ Đã hồi phục\', \'🚨 Cảnh báo\')} [@{triggerBody()?[\'data\']?[\'essentials\']?[\'severity\']}] @{triggerBody()?[\'data\']?[\'essentials\']?[\'alertRule\']}\n@{triggerBody()?[\'data\']?[\'essentials\']?[\'description\']}\nLúc: @{triggerBody()?[\'data\']?[\'essentials\']?[\'firedDateTime\']} (UTC)'
              disable_web_page_preview: true
            }
          }
          runtimeConfiguration: {
            secureData: { properties: [ 'inputs' ] }
          }
        }
      }
    }
  }
}

resource actionGroup 'Microsoft.Insights/actionGroups@2023-01-01' = {
  name: 'ag-${prefix}'
  location: 'global'
  properties: {
    groupShortName: 'mamola'
    enabled: true
    emailReceivers: [
      { name: 'email', emailAddress: alertEmail, useCommonAlertSchema: true }
    ]
    azureAppPushReceivers: [
      { name: 'app-azure', emailAddress: alertEmail }
    ]
    webhookReceivers: useTelegram ? [
      {
        name: 'telegram'
        serviceUri: listCallbackUrl(resourceId('Microsoft.Logic/workflows/triggers', 'logic-${prefix}-telegram', 'manual'), '2019-05-01').value
        useCommonAlertSchema: true
      }
    ] : []
  }
  dependsOn: [ telegram ]
}

// Metric alert: mỗi tín hiệu khoảng 0,1 USD/tháng. Tự hủy khi chỉ số trở lại bình thường (autoMitigate).
var metricAlerts = [
  {
    id: 'vm-cpu'
    name: 'VM CPU trên 80%'
    description: 'CPU của VM trung bình trên 80% trong 5 phút. Xem docs/runbook.md, mục Chậm, hết bộ nhớ.'
    scope: vmId
    namespace: 'Microsoft.Compute/virtualMachines'
    metric: 'Percentage CPU'
    op: 'GreaterThan'
    threshold: 80
    agg: 'Average'
    window: 'PT5M'
    severity: 2
    dims: []
  }
  {
    id: 'vm-ram'
    name: 'VM RAM còn dưới 150 MB'
    description: 'VM 1 GB RAM sắp hết bộ nhớ (trung bình 5 phút). docker stats, dc restart api; lặp lại thì nâng cấu hình.'
    scope: vmId
    namespace: 'Microsoft.Compute/virtualMachines'
    metric: 'Available Memory Bytes'
    op: 'LessThan'
    threshold: 157286400
    agg: 'Average'
    window: 'PT5M'
    severity: 2
    dims: []
  }
  {
    id: 'vm-cpu-credit'
    name: 'VM sắp hết tín dụng CPU'
    description: 'VM dòng B hết tín dụng thì bị bóp CPU về mức nền. Còn dưới 30 tín dụng.'
    scope: vmId
    namespace: 'Microsoft.Compute/virtualMachines'
    metric: 'CPU Credits Remaining'
    op: 'LessThan'
    threshold: 30
    agg: 'Average'
    window: 'PT15M'
    severity: 3
    dims: []
  }
  {
    id: 'pg-cpu'
    name: 'Postgres CPU trên 70%'
    description: 'CPU của Postgres trung bình trên 70% trong 15 phút.'
    scope: pgId
    namespace: 'Microsoft.DBforPostgreSQL/flexibleServers'
    metric: 'cpu_percent'
    op: 'GreaterThan'
    threshold: 70
    agg: 'Average'
    window: 'PT15M'
    severity: 2
    dims: []
  }
  {
    id: 'pg-storage'
    name: 'Postgres ổ đĩa trên 80%'
    description: 'Ổ đĩa của Postgres dùng trên 80%.'
    scope: pgId
    namespace: 'Microsoft.DBforPostgreSQL/flexibleServers'
    metric: 'storage_percent'
    op: 'GreaterThan'
    threshold: 80
    agg: 'Maximum'
    window: 'PT15M'
    severity: 2
    dims: []
  }
  {
    id: 'api-5xx'
    name: 'Hơn 10 lỗi 5xx trong 5 phút'
    description: 'API trả hơn 10 lỗi 5xx trong 5 phút. Xem Workbook Sức khỏe hệ thống, bảng Request lỗi và Exception.'
    scope: appInsights.id
    namespace: 'microsoft.insights/components'
    metric: 'requests/failed'
    op: 'GreaterThan'
    threshold: 10
    agg: 'Count'
    window: 'PT5M'
    severity: 1
    dims: [
      { name: 'request/resultCode', operator: 'Include', values: [ '500', '502', '503', '504' ] }
    ]
  }
]

resource alerts 'Microsoft.Insights/metricAlerts@2018-03-01' = [for a in metricAlerts: {
  name: '${prefix}-${a.id}'
  location: 'global'
  properties: {
    description: '${a.name}. ${a.description}'
    severity: a.severity
    enabled: true
    scopes: [ a.scope ]
    evaluationFrequency: 'PT1M'
    windowSize: a.window
    autoMitigate: true
    criteria: {
      'odata.type': 'Microsoft.Azure.Monitor.SingleResourceMultipleMetricCriteria'
      allOf: [
        {
          criterionType: 'StaticThresholdCriterion'
          name: 'dieu-kien'
          metricNamespace: a.namespace
          metricName: a.metric
          operator: a.op
          threshold: a.threshold
          timeAggregation: a.agg
          dimensions: a.dims
          skipMetricValidation: true
        }
      ]
    }
    actions: [ { actionGroupId: actionGroup.id } ]
  }
}]

// Log alert: metric chuẩn không tách được theo route, nên độ trễ nhóm paper đọc từ bảng requests (khoảng 0,5–1,5 USD/tháng)
resource paperLatency 'Microsoft.Insights/scheduledQueryRules@2023-03-15-preview' = {
  name: '${prefix}-paper-latency'
  location: location
  properties: {
    displayName: '${prefix} - Độ trễ nhóm paper trên 2000 ms'
    description: 'p95 độ trễ API Đầu tư giả lập trên 2 giây trong 15 phút (ít nhất 20 request được gửi lên).'
    severity: 2
    enabled: true
    scopes: [ appInsights.id ]
    evaluationFrequency: 'PT15M'
    windowSize: 'PT15M'
    autoMitigate: true
    criteria: {
      allOf: [
        {
          query: 'requests\n| where tostring(customDimensions["mamola.api_group"]) == "paper"\n| summarize p95 = percentile(duration, 95), n = count()\n| where n >= 20 and p95 > 2000'
          timeAggregation: 'Count'
          operator: 'GreaterThan'
          threshold: 0
          failingPeriods: { numberOfEvaluationPeriods: 1, minFailingPeriodsToAlert: 1 }
        }
      ]
    }
    actions: { actionGroups: [ actionGroup.id ] }
  }
}

// Chạm trần ngày là dấu hiệu sắp vượt gói miễn phí (trần ngày x 31 < 4 GB): Log Analytics ngừng ghi tới 0 giờ UTC
resource capReached 'Microsoft.Insights/scheduledQueryRules@2023-03-15-preview' = {
  name: '${prefix}-ingestion-cap'
  location: location
  properties: {
    displayName: '${prefix} - Chạm trần dung lượng ghi'
    description: 'Log Analytics đã chạm trần ${dailyCapGb} GB hôm nay và ngừng ghi tới 7 giờ sáng giờ Việt Nam. Xem docs/monitoring.md#dung-lượng.'
    severity: 3
    enabled: true
    scopes: [ workspace.id ]
    evaluationFrequency: 'PT1H'
    windowSize: 'PT1H'
    autoMitigate: false
    criteria: {
      allOf: [
        {
          query: '_LogOperation\n| where Category =~ "Ingestion"\n| where Detail contains "OverQuota"'
          timeAggregation: 'Count'
          operator: 'GreaterThan'
          threshold: 0
          failingPeriods: { numberOfEvaluationPeriods: 1, minFailingPeriodsToAlert: 1 }
        }
      ]
    }
    actions: { actionGroups: [ actionGroup.id ] }
  }
}

// Job trên VM (scripts/job_heartbeat.py gửi job_run khi unit dừng): lỗi trong giờ qua, không chạy xong đúng lịch của
// deploy/*.timer (giờ VN; lịch ở đây phải khớp file timer), file giá cũ lúc quét. Job chạy dày (fills, contest-remind) và
// theo tháng (contest-create) chỉ báo khi lỗi. Ngày lễ timer vẫn chạy, script tự bỏ qua nên không báo nhầm.
resource jobsAlert 'Microsoft.Insights/scheduledQueryRules@2023-03-15-preview' = {
  name: '${prefix}-jobs'
  location: location
  properties: {
    displayName: '${prefix} - Job lỗi, trễ hoặc giá cũ'
    description: 'Job systemd trên VM lỗi, không chạy xong đúng giờ, hoặc file giá trong cache/ cũ hơn 30 giờ lúc quét. Xem Workbook Hành vi người dùng, mục Job; trên VM: systemctl list-timers wyckoff-*, journalctl -u wyckoff-<job>.service.'
    severity: 2
    enabled: true
    scopes: [ appInsights.id ]
    evaluationFrequency: 'PT1H'
    windowSize: 'P2D'
    autoMitigate: true
    criteria: {
      allOf: [
        {
          query: '''
let now_vn = now() + 7h;
let schedule = datatable(job: string, at: timespan, weekdays: bool, grace: timespan) [
    "paper", time(15:10), true, 45m,
    "paper", time(16:40), true, 45m,
    "scan", time(16:15), true, 45m,
    "foreign", time(16:30), true, 45m,
    "alerts", time(16:25), true, 45m,
    "contest-rank", time(17:00), true, 45m,
    "macro", time(16:40), false, 45m,
    "backup", time(02:30), false, 60m,
    "trial-purge", time(03:30), false, 45m,
    "ticks-purge", time(03:45), false, 45m
];
let runs = customEvents
    | where name == "job_run"
    | extend job = tostring(customDimensions.job), result = tostring(customDimensions.result);
// Lịch trước lần heartbeat đầu tiên (mới cài drop-in) không tính là trễ
let first_seen = toscalar(runs | summarize min(timestamp));
let late = schedule
    | extend d = range(0, 3, 1)
    | mv-expand d to typeof(int)
    | extend due_vn = startofday(now_vn) - d * 1d + at
    | where due_vn + grace <= now_vn and (not(weekdays) or dayofweek(due_vn) between (1d .. 5d))
    | summarize due_vn = max(due_vn) by job
    | extend due = due_vn - 7h
    | where due > ago(26h) and due > first_seen
    | join kind=leftouter (runs | where result == "success" | summarize last_ok = max(timestamp) by job) on job
    | where isnull(last_ok) or last_ok < due
    | project job, problem = strcat("chưa chạy xong lịch ", format_datetime(due_vn, "HH:mm dd/MM"));
let failed = runs
    | where timestamp > ago(65m) and result != "success"
    | summarize n = count() by job
    | project job, problem = strcat("lỗi ", n, " lần trong 1 giờ");
let prices = runs
    | where job == "scan" and timestamp > ago(26h)
    | summarize arg_max(timestamp, age = todouble(customDimensions.price_age_h))
    | where age > 30
    | project job = "gia", problem = strcat("file giá cũ ", age, " giờ lúc quét");
union late, failed, prices
'''
          timeAggregation: 'Count'
          operator: 'GreaterThan'
          threshold: 0
          failingPeriods: { numberOfEvaluationPeriods: 1, minFailingPeriodsToAlert: 1 }
        }
      ]
    }
    actions: { actionGroups: [ actionGroup.id ] }
  }
}

// Chi phí LLM trong ngày (giờ VN) từ sự kiện llm_call; API tự chặn khi vượt trần, cảnh báo để biết trước
resource llmCost 'Microsoft.Insights/scheduledQueryRules@2023-03-15-preview' = {
  name: '${prefix}-llm-cost'
  location: location
  properties: {
    displayName: '${prefix} - Chi phí LLM đạt 80% trần ngày'
    description: 'Chi phí LLM hôm nay (giờ Việt Nam) đạt 80% trần ${llmDailyBudgetUsd} USD. Xem Workbook Hành vi người dùng, mục Chi phí; scripts/llm_usage.py --days 1 --by user.'
    severity: 3
    enabled: true
    scopes: [ appInsights.id ]
    evaluationFrequency: 'PT1H'
    windowSize: 'P1D'
    autoMitigate: true
    criteria: {
      allOf: [
        {
          query: 'customEvents\n| where name == "llm_call" and timestamp >= startofday(now() + 7h) - 7h\n| summarize cost = sum(todouble(customDimensions.cost_usd))\n| where cost >= ${llmDailyBudgetUsd} * 0.8'
          timeAggregation: 'Count'
          operator: 'GreaterThan'
          threshold: 0
          failingPeriods: { numberOfEvaluationPeriods: 1, minFailingPeriodsToAlert: 1 }
        }
      ]
    }
    actions: { actionGroups: [ actionGroup.id ] }
  }
}

// Ngân sách tháng của cả resource group (VM, Postgres, lưu trữ, giám sát); Cost Management miễn phí
resource budget 'Microsoft.Consumption/budgets@2023-11-01' = if (monthlyBudgetUsd > 0) {
  name: 'budget-${prefix}'
  properties: {
    category: 'Cost'
    amount: monthlyBudgetUsd
    timeGrain: 'Monthly'
    timePeriod: { startDate: budgetStartDate }
    notifications: {
      actual80: {
        enabled: true
        operator: 'GreaterThanOrEqualTo'
        threshold: 80
        thresholdType: 'Actual'
        contactEmails: [ alertEmail ]
        contactGroups: [ actionGroup.id ]
        locale: 'en-us'
      }
      forecast100: {
        enabled: true
        operator: 'GreaterThanOrEqualTo'
        threshold: 100
        thresholdType: 'Forecasted'
        contactEmails: [ alertEmail ]
        contactGroups: [ actionGroup.id ]
        locale: 'en-us'
      }
    }
  }
}

resource workbookBehavior 'Microsoft.Insights/workbooks@2023-06-01' = {
  name: guid(resourceGroup().id, 'mamola-workbook-behavior')
  location: location
  kind: 'shared'
  properties: {
    displayName: 'Mamola - Hành vi người dùng'
    category: 'workbook'
    sourceId: appInsights.id
    serializedData: loadTextContent('workbook-behavior.json')
  }
}

resource workbook 'Microsoft.Insights/workbooks@2023-06-01' = {
  name: guid(resourceGroup().id, 'mamola-workbook-health')
  location: location
  kind: 'shared'
  properties: {
    displayName: 'Mamola - Sức khỏe hệ thống'
    category: 'workbook'
    sourceId: appInsights.id
    serializedData: replace(replace(loadTextContent('workbook-health.json'), '__WORKSPACE_ID__', workspace.id), '__DAILY_CAP__', dailyCapGb)
  }
}

// Ô biểu đồ metric của Portal Dashboard
func chart(id string, ns string, metric string, agg int, label string, title string) object => {
  resourceMetadata: { id: id }
  name: metric
  aggregationType: agg          // 1 Sum, 3 Min, 4 Avg, 7 Count
  namespace: ns
  metricVisualization: { displayName: label }
  title: title
}

var tiles = [
  {
    title: 'Request/giây và người dùng'
    metrics: [
      chart(appInsights.id, 'microsoft.insights/components', 'requests/rate', 4, 'Request/giây', '')
      chart(appInsights.id, 'microsoft.insights/components', 'users/count', 7, 'Người dùng', '')
    ]
  }
  {
    title: 'Request lỗi và exception'
    metrics: [
      chart(appInsights.id, 'microsoft.insights/components', 'requests/failed', 7, 'Request lỗi', '')
      chart(appInsights.id, 'microsoft.insights/components', 'exceptions/count', 7, 'Exception', '')
    ]
  }
  {
    title: 'Thời gian phản hồi trung bình (ms)'
    metrics: [
      chart(appInsights.id, 'microsoft.insights/components', 'requests/duration', 4, 'Thời gian phản hồi', '')
    ]
  }
  {
    title: 'VM: CPU % và tín dụng CPU'
    metrics: [
      chart(vmId, 'microsoft.compute/virtualmachines', 'Percentage CPU', 4, 'CPU %', '')
      chart(vmId, 'microsoft.compute/virtualmachines', 'CPU Credits Remaining', 4, 'Tín dụng CPU', '')
    ]
  }
  {
    title: 'VM: RAM còn trống (byte)'
    metrics: [
      chart(vmId, 'microsoft.compute/virtualmachines', 'Available Memory Bytes', 4, 'RAM còn trống', '')
    ]
  }
  {
    title: 'Postgres: CPU, RAM, ổ đĩa (%)'
    metrics: [
      chart(pgId, 'microsoft.dbforpostgresql/flexibleservers', 'cpu_percent', 4, 'CPU %', '')
      chart(pgId, 'microsoft.dbforpostgresql/flexibleservers', 'memory_percent', 4, 'RAM %', '')
      chart(pgId, 'microsoft.dbforpostgresql/flexibleservers', 'storage_percent', 4, 'Ổ đĩa %', '')
    ]
  }
]

var workbookUrl = 'https://portal.azure.com/#@/resource${workbook.id}/workbook'

resource dashboard 'Microsoft.Portal/dashboards@2020-09-01-preview' = {
  name: 'dash-${prefix}'
  location: location
  tags: { 'hidden-title': 'Mamola - Giám sát' }
  properties: {
    lenses: [
      {
        order: 0
        parts: concat([
          {
            position: { x: 0, y: 0, colSpan: 12, rowSpan: 2 }
            metadata: {
              type: 'Extension/HubsExtension/PartType/MarkdownPart'
              inputs: []
              settings: {
                content: {
                  settings: {
                    title: 'Mamola - Giám sát'
                    subtitle: 'Lộ trình ra mắt 1.4'
                    content: 'Số request đã nhân theo tỷ lệ lấy mẫu. Độ trễ theo nhóm learning, paper, portfolio, contest, lỗi và exception chi tiết: [Workbook Sức khỏe hệ thống](${workbookUrl}). Live Metrics: mở Application Insights appi-${prefix}. Hướng dẫn: docs/monitoring.md.'
                  }
                }
              }
            }
          }
        ], map(range(0, length(tiles)), i => {
          position: { x: (i % 2) * 6, y: 2 + (i / 2) * 4, colSpan: 6, rowSpan: 4 }
          metadata: {
            type: 'Extension/HubsExtension/PartType/MonitorChartPart'
            inputs: [
              {
                name: 'options'
                isOptional: true
                value: {
                  chart: {
                    title: tiles[i].title
                    metrics: tiles[i].metrics
                    visualization: { chartType: 2 }
                    timespan: { relative: { duration: 86400000 } }
                  }
                }
              }
              { name: 'sharedTimeRange', isOptional: true }
            ]
          }
        }))
      }
    ]
    metadata: {
      model: {
        timeRange: { value: { relative: { duration: 24, timeUnit: 1 } }, type: 'MsPortalFx.Composition.Configuration.ValueTypes.TimeRange' }
      }
    }
  }
}

output appInsightsName string = appInsights.name
output workbookId string = workbook.id
output workbookBehaviorId string = workbookBehavior.id
output dashboardId string = dashboard.id
