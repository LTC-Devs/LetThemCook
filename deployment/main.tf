terraform {
  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 4.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }
}

provider "azurerm" {
  features {}
  subscription_id = var.subscription_id
}

resource "azurerm_resource_group" "rg" {
  name     = "ltc-rg"
  location = "denmarkeast"
}

resource "azurerm_virtual_network" "vnet" {
  name                = "ltc-vnet"
  address_space       = ["10.0.0.0/16"]
  resource_group_name = azurerm_resource_group.rg.name
  location            = azurerm_resource_group.rg.location

  subnet {
    name             = "ltc-default-subnet"
    address_prefixes = ["10.0.1.0/24"]
  }
}

resource "azurerm_public_ip" "public-ip" {
  name                = "ltc-public-ip"
  resource_group_name = azurerm_resource_group.rg.name
  location            = azurerm_resource_group.rg.location
  allocation_method   = "Static"
  sku                 = "Standard"
  domain_name_label   = "ltc"
}

resource "azurerm_network_interface" "nic" {
  name                = "ltc-vm-nic"
  resource_group_name = azurerm_resource_group.rg.name
  location            = azurerm_resource_group.rg.location

  ip_configuration {
    name                          = "internal"
    subnet_id                     = one(azurerm_virtual_network.vnet.subnet).id
    private_ip_address_allocation = "Dynamic"
    public_ip_address_id          = azurerm_public_ip.public-ip.id
  }
}

resource "azurerm_network_security_group" "nsg" {
  name                = "ltc-vm-nsg"
  resource_group_name = azurerm_resource_group.rg.name
  location            = azurerm_resource_group.rg.location

  security_rule {
    name                       = "AllowSSH"
    priority                   = 1001
    direction                  = "Inbound"
    access                     = "Allow"
    protocol                   = "Tcp"
    source_port_range          = "*"
    destination_port_range     = "22"
    source_address_prefix      = "*"
    destination_address_prefix = "*"
  }

  security_rule {
    name                       = "AllowHTTP"
    priority                   = 1002
    direction                  = "Inbound"
    access                     = "Allow"
    protocol                   = "Tcp"
    source_port_range          = "*"
    destination_port_ranges    = ["80", "443"]
    source_address_prefix      = "*"
    destination_address_prefix = "*"
  }
}

resource "azurerm_network_interface_security_group_association" "nic-nsg" {
  network_interface_id      = azurerm_network_interface.nic.id
  network_security_group_id = azurerm_network_security_group.nsg.id
}

resource "azurerm_linux_virtual_machine" "vm" {
  name                = "ltc-prod-vm"
  resource_group_name = azurerm_resource_group.rg.name
  location            = azurerm_resource_group.rg.location
  size                = "Standard_B2ats_v2"
  admin_username      = "caretaker"

  admin_ssh_key {
    username   = "caretaker"
    public_key = file("./id_rsa.pub")
  }

  network_interface_ids = [
    azurerm_network_interface.nic.id,
  ]

  os_disk {
    caching              = "ReadWrite"
    storage_account_type = "Standard_LRS"
    disk_size_gb         = 30
  }

  source_image_reference {
    publisher = "Debian"
    offer     = "debian-13"
    sku       = "13-gen2"
    version   = "latest"
  }

  custom_data = base64encode(templatefile("${path.module}/cloud-init.yaml", {
    deploy_key_base64 = base64encode(var.github_deploy_private_key)
    db_password       = random_password.database.result
    admin_password    = random_password.admin.result
    app_url           = azurerm_public_ip.public-ip.fqdn
    ssl_fullchain     = filebase64("./cert/fullchain.pem")
    ssl_privkey       = filebase64("./cert/privkey.pem")
  }))
}

resource "random_password" "database" {
  length = 24
}

output "database_password" {
  value     = random_password.database.result
  sensitive = true
}

resource "random_password" "admin" {
  length = 24
}

output "admin_password" {
  value     = random_password.admin.result
  sensitive = true
}

output "vm_public_ip" {
  value = azurerm_public_ip.public-ip.ip_address
}

output "vm_domain" {
  value = azurerm_public_ip.public-ip.fqdn
}

variable "subscription_id" {
  type = string
}

variable "github_deploy_private_key" {
  type = string
}
