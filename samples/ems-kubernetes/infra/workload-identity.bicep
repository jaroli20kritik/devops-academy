// EMS API ke liye user-assigned managed identity + federated credential (Kubernetes ServiceAccount se trust)
param location string = resourceGroup().location
param oidcIssuerUrl string
param namespace string = 'ems-stg'
param serviceAccountName string = 'ems-api'

resource uami 'Microsoft.ManagedIdentity/userAssignedIdentities@2024-11-30' = {
  name: 'id-ems-api-${namespace}'
  location: location
}

resource fic 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2024-11-30' = {
  parent: uami
  name: 'aks-${namespace}-${serviceAccountName}'
  properties: {
    issuer: oidcIssuerUrl
    subject: 'system:serviceaccount:${namespace}:${serviceAccountName}'
    audiences: ['api://AzureADTokenExchange']
  }
}

output clientId string = uami.properties.clientId
output principalId string = uami.properties.principalId
