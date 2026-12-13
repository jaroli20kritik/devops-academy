param location string
param name string
param tags object
@description('Log Analytics workspace (diagnostics ke liye)')
param logAnalyticsId string

resource kv 'Microsoft.KeyVault/vaults@2026-02-01' = {
  name: name
  location: location
  tags: tags
  properties: {
    tenantId: subscription().tenantId
    sku: { family: 'A', name: 'standard' }
    enableRbacAuthorization: true
    enableSoftDelete: true
    softDeleteRetentionInDays: 30
    enablePurgeProtection: true
    publicNetworkAccess: 'Enabled'
  }
}

// categoryGroup ke liye preview API chahiye; linter ka recent-version rule yahan jaan-boojh ke band
#disable-next-line use-recent-api-versions
resource kvDiag 'Microsoft.Insights/diagnosticSettings@2021-05-01-preview' = {
  name: 'to-log-analytics'
  scope: kv
  properties: {
    workspaceId: logAnalyticsId
    logs: [ { categoryGroup: 'audit', enabled: true } ]
  }
}

output id string = kv.id
output uri string = kv.properties.vaultUri
