// EMS project step 12 — EMS ka Azure environment (staging / production) ek template se.
// Status: `bicep build` + `bicep lint` se check kiya (12 Dec 2026). Azure pe deploy NAHI kiya (subscription nahi).
targetScope = 'resourceGroup'

@allowed([ 'stg', 'prod' ])
param environmentName string
param location string = resourceGroup().location
@description('Container image tag (GitHub Actions docker-publish se), jaise sha-3f9c2e1')
param imageTag string
param sqlAdminGroupObjectId string
param sqlAdminGroupName string = 'ems-sql-admins'

var prefix = 'ems-${environmentName}'
var uniq = uniqueString(resourceGroup().id)
var tags = {
  app: 'ems'
  env: environmentName
  owner: 'ems-team'
  costCenter: 'hr-it'
}

module monitoring 'modules/monitoring.bicep' = {
  name: 'monitoring'
  params: { location: location, prefix: prefix, tags: tags }
}

module registry 'modules/registry.bicep' = {
  name: 'registry'
  params: { location: location, name: 'acrems${environmentName}${uniq}', tags: tags }
}

module keyVault 'modules/keyvault.bicep' = {
  name: 'keyvault'
  params: {
    location: location
    name: take('kv-${prefix}-${uniq}', 24)
    tags: tags
    logAnalyticsId: monitoring.outputs.logAnalyticsId
  }
}

module sql 'modules/sql.bicep' = {
  name: 'sql'
  params: {
    location: location
    serverName: 'sql-${prefix}-${uniq}'
    tags: tags
    sqlAdminGroupObjectId: sqlAdminGroupObjectId
    sqlAdminGroupName: sqlAdminGroupName
  }
}

module api 'modules/containerapp.bicep' = {
  name: 'api'
  params: {
    location: location
    prefix: prefix
    tags: tags
    logAnalyticsId: monitoring.outputs.logAnalyticsId
    acrLoginServer: registry.outputs.loginServer
    acrName: 'acrems${environmentName}${uniq}'
    keyVaultName: take('kv-${prefix}-${uniq}', 24)
    imageTag: imageTag
    appInsightsConnectionString: monitoring.outputs.appInsightsConnectionString
    sqlServerFqdn: sql.outputs.serverFqdn
    sqlDatabaseName: sql.outputs.databaseName
    keyVaultUri: keyVault.outputs.uri
  }
}

output apiUrl string = 'https://${api.outputs.fqdn}'
output acrLoginServer string = registry.outputs.loginServer
output apiIdentityPrincipalId string = api.outputs.identityPrincipalId
