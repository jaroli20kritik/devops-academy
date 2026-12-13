param location string
@description('ACR naam: sirf letters / digits, globally unique')
@minLength(5)
@maxLength(50)
param name string
param tags object

resource acr 'Microsoft.ContainerRegistry/registries@2025-11-01' = {
  name: name
  location: location
  tags: tags
  sku: { name: 'Basic' }
  properties: {
    adminUserEnabled: false
  }
}

output id string = acr.id
output loginServer string = acr.properties.loginServer
