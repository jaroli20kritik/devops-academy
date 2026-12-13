param location string
param prefix string
param tags object
param logAnalyticsId string
param acrLoginServer string
param acrName string
param keyVaultName string
@description('Image tag, jaise sha-3f9c2e1')
param imageTag string
param appInsightsConnectionString string
param sqlServerFqdn string
param sqlDatabaseName string
param keyVaultUri string

resource identity 'Microsoft.ManagedIdentity/userAssignedIdentities@2024-11-30' = {
  name: '${prefix}-api-id'
  location: location
  tags: tags
}

resource acr 'Microsoft.ContainerRegistry/registries@2025-11-01' existing = {
  name: acrName
}

resource kv 'Microsoft.KeyVault/vaults@2026-02-01' existing = {
  name: keyVaultName
}

// AcrPull (built-in role id 7f951dda-...) — sirf is registry pe, poore RG pe nahi
resource acrPull 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(acr.id, identity.id, 'acrpull')
  scope: acr
  properties: {
    principalId: identity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '7f951dda-4ed3-4680-a7ca-43fe172d538d')
  }
}

// Key Vault Secrets User (built-in role id 4633458b-...) — secrets padh sake, likh nahi
resource kvSecretsUser 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(kv.id, identity.id, 'kvsecretsuser')
  scope: kv
  properties: {
    principalId: identity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '4633458b-17de-408a-b874-0445c86b69e6')
  }
}

resource env 'Microsoft.App/managedEnvironments@2026-01-01' = {
  name: '${prefix}-cae'
  location: location
  tags: tags
  properties: {
    // Workload profiles environment (default type): Consumption profile + aage chal ke VNet /27, NAT gateway, UDR support
    workloadProfiles: [ { name: 'Consumption', workloadProfileType: 'Consumption' } ]
    appLogsConfiguration: {
      destination: 'log-analytics'
      logAnalyticsConfiguration: {
        customerId: reference(logAnalyticsId, '2025-07-01').customerId
        sharedKey: listKeys(logAnalyticsId, '2025-07-01').primarySharedKey
      }
    }
  }
}

resource api 'Microsoft.App/containerApps@2026-01-01' = {
  name: '${prefix}-api'
  location: location
  tags: tags
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${identity.id}': {} }
  }
  dependsOn: [ acrPull ]
  properties: {
    managedEnvironmentId: env.id
    workloadProfileName: 'Consumption'
    configuration: {
      ingress: {
        external: true
        targetPort: 8080
        transport: 'auto'
      }
      registries: [ { server: acrLoginServer, identity: identity.id } ]
    }
    template: {
      containers: [
        {
          name: 'api'
          image: '${acrLoginServer}/ems-api:${imageTag}'
          resources: { cpu: json('0.5'), memory: '1Gi' }
          env: [
            { name: 'APPLICATIONINSIGHTS_CONNECTION_STRING', value: appInsightsConnectionString }
            { name: 'AZURE_CLIENT_ID', value: identity.properties.clientId }
            { name: 'KeyVault__Uri', value: keyVaultUri }
            {
              name: 'ConnectionStrings__Default'
              value: 'Server=tcp:${sqlServerFqdn},1433;Database=${sqlDatabaseName};Authentication=Active Directory Managed Identity;User Id=${identity.properties.clientId};Encrypt=True;'
            }
          ]
          probes: [
            { type: 'Liveness', httpGet: { path: '/health', port: 8080 }, periodSeconds: 30 }
            { type: 'Readiness', httpGet: { path: '/health', port: 8080 }, periodSeconds: 10 }
          ]
        }
      ]
      scale: { minReplicas: 0, maxReplicas: 3 }
    }
  }
}

output fqdn string = api.properties.configuration.ingress.fqdn
output identityPrincipalId string = identity.properties.principalId
