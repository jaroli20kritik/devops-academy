variable "environment" {
  description = "dev / stg / prod"
  type        = string
  validation {
    condition     = contains(["dev", "stg", "prod"], var.environment)
    error_message = "environment sirf dev, stg ya prod ho sakta hai."
  }
}

variable "location" {
  description = "Azure region"
  type        = string
  default     = "centralindia"
}

variable "acr_sku" {
  description = "ACR SKU"
  type        = string
  default     = "Standard"
}

variable "tags" {
  description = "Common tags"
  type        = map(string)
  default = {
    app        = "ems"
    managed_by = "terraform"
  }
}
