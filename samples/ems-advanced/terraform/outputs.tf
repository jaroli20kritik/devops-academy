output "resource_group_name" {
  value = azurerm_resource_group.ems.name
}

output "acr_login_server" {
  value = azurerm_container_registry.ems.login_server
}

output "log_analytics_workspace_id" {
  value = module.observability.workspace_id
}
