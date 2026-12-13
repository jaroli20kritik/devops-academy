// JAAN-BOOJH KAR GALAT Bicep (linter practice). Kabhi deploy mat karna.
param adminPassword string = 'P@ssw0rd123!'

resource server 'Microsoft.Sql/servers@2025-01-01' = {
  name: 'sql-ems-demo'
  location: 'eastus'
  properties: {
    administratorLogin: 'emsadmin'
    administratorLoginPassword: adminPassword
    minimalTlsVersion: '1.0'
  }
}

output connection string = 'Server=${server.properties.fullyQualifiedDomainName};Password=${adminPassword}'
output sku int = server.properties.state
