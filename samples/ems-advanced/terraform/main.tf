locals {
  name   = "ems-${var.environment}"
  suffix = substr(sha1("${var.environment}-${data.azurerm_client_config.current.subscription_id}"), 0, 6)
  tags   = merge(var.tags, { environment = var.environment })
}

data "azurerm_client_config" "current" {}

resource "azurerm_resource_group" "ems" {
  name     = "rg-${local.name}"
  location = var.location
  tags     = local.tags
}

module "observability" {
  source              = "./modules/observability"
  name                = local.name
  location            = azurerm_resource_group.ems.location
  resource_group_name = azurerm_resource_group.ems.name
  retention_in_days   = var.environment == "prod" ? 90 : 30
  tags                = local.tags
}

resource "azurerm_container_registry" "ems" {
  name                          = "acrems${var.environment}${local.suffix}"
  resource_group_name           = azurerm_resource_group.ems.name
  location                      = azurerm_resource_group.ems.location
  sku                           = var.acr_sku
  admin_enabled                 = false
  public_network_access_enabled = true
  tags                          = local.tags
}

resource "azurerm_key_vault" "ems" {
  name                       = "kv-${local.name}-${local.suffix}"
  resource_group_name        = azurerm_resource_group.ems.name
  location                   = azurerm_resource_group.ems.location
  tenant_id                  = data.azurerm_client_config.current.tenant_id
  sku_name                   = "standard"
  rbac_authorization_enabled = true
  purge_protection_enabled   = true
  soft_delete_retention_days = 90
  tags                       = local.tags
}
