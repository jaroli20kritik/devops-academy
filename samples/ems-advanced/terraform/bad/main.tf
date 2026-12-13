# JAAN-BOOJHKAR GALAT — checkov findings ke liye
resource "azurerm_container_registry" "bad" {
  name                = "acrbad001"
  resource_group_name = "rg-bad"
  location            = "centralindia"
  sku                 = "Basic"
  admin_enabled       = true
}

resource "azurerm_storage_account" "bad" {
  name                            = "stbad001"
  resource_group_name             = "rg-bad"
  location                        = "centralindia"
  account_tier                    = "Standard"
  account_replication_type        = "LRS"
  min_tls_version                 = "TLS1_0"
  allow_nested_items_to_be_public = true
  https_traffic_only_enabled      = false
}

resource "azurerm_key_vault" "bad" {
  name                     = "kv-bad-001"
  resource_group_name      = "rg-bad"
  location                 = "centralindia"
  tenant_id                = "00000000-0000-0000-0000-000000000000"
  sku_name                 = "standard"
  purge_protection_enabled = false
}
