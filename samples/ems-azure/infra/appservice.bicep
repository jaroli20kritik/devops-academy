// EMS ka App Service variant (code deploy, .NET 10 Linux). Container Apps ka alternative.
// Status: bicep lint / build se check (12 Dec 2026). Deploy NAHI kiya.
param location string = resourceGroup().location
param appName string
@allowed([ 'F1', 'B1', 'P0v3' ])
param skuName string = 'B1'

resource plan 'Microsoft.Web/serverfarms@2025-03-01' = {
  name: 'plan-${appName}'
  location: location
  kind: 'linux'
  sku: { name: skuName }
  properties: { reserved: true }      // Linux plan ke liye zaroori
}

resource app 'Microsoft.Web/sites@2025-03-01' = {
  name: appName
  location: location
  identity: { type: 'SystemAssigned' }
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    siteConfig: {
      linuxFxVersion: 'DOTNETCORE|10.0'
      alwaysOn: skuName != 'F1'          // Free tier pe Always On nahi
      ftpsState: 'Disabled'
      minTlsVersion: '1.2'
      healthCheckPath: '/health'
      appSettings: [
        { name: 'ASPNETCORE_ENVIRONMENT', value: 'Staging' }
      ]
    }
  }
}

output url string = 'https://${app.properties.defaultHostName}'
output principalId string = app.identity.principalId
