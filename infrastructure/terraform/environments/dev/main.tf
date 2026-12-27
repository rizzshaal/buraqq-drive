
terraform {
  required_version = ">= 1.5.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  backend "s3" {
    bucket       = "buraqq-terraform-state-381232836752-ap-south-1"
    key          = "buraqq/dev/terraform.tfstate"
    region       = "ap-south-1"
    profile      = "buraqq"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region  = "ap-south-1"
  profile = "buraqq"
}

# Find available Availability Zones
data "aws_availability_zones" "available" {
  state = "available"
}

# VPC
resource "aws_vpc" "buraqq_vpc" {
  cidr_block           = "10.0.0.0/16"
  enable_dns_support   = true
  enable_dns_hostnames = true

  tags = {
    Name        = "buraqq-vpc"
    Environment = "dev"
    Project     = "Buraqq-Drive"
  }
}

# Internet Gateway
resource "aws_internet_gateway" "buraqq_igw" {
  vpc_id = aws_vpc.buraqq_vpc.id

  tags = {
    Name = "buraqq-igw"
  }
}

# Public Subnets
resource "aws_subnet" "public" {
  count = 2

  vpc_id                  = aws_vpc.buraqq_vpc.id
  cidr_block              = ["10.0.1.0/24", "10.0.2.0/24"][count.index]
  availability_zone       = data.aws_availability_zones.available.names[count.index]
  map_public_ip_on_launch = true

  tags = {
    Name = "buraqq-public-${count.index + 1}"
    Tier = "Public"
  }
}

# Private Subnets
resource "aws_subnet" "private" {
  count = 2

  vpc_id            = aws_vpc.buraqq_vpc.id
  cidr_block        = ["10.0.11.0/24", "10.0.12.0/24"][count.index]
  availability_zone = data.aws_availability_zones.available.names[count.index]

  tags = {
    Name = "buraqq-private-${count.index + 1}"
    Tier = "Private"
  }
}

# Public Route Table
resource "aws_route_table" "public" {
  vpc_id = aws_vpc.buraqq_vpc.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.buraqq_igw.id
  }

  tags = {
    Name = "buraqq-public-rt"
  }
}

resource "aws_route_table_association" "public" {
  count = 2

  subnet_id      = aws_subnet.public[count.index].id
  route_table_id = aws_route_table.public.id
}

# Private Route Table
resource "aws_route_table" "private" {
  vpc_id = aws_vpc.buraqq_vpc.id

  tags = {
    Name = "buraqq-private-rt"
  }
}

resource "aws_route_table_association" "private" {
  count = 2

  subnet_id      = aws_subnet.private[count.index].id
  route_table_id = aws_route_table.private.id
}

# ALB Security Group
resource "aws_security_group" "alb_sg" {
  name        = "buraqq-alb-sg"
  description = "Allow public HTTP and HTTPS traffic"
  vpc_id      = aws_vpc.buraqq_vpc.id

  ingress {
    description = "Allow HTTP"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    description = "Allow HTTPS"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name    = "buraqq-alb-sg"
    Project = "Buraqq-Drive"
  }
}

# Application Security Group
resource "aws_security_group" "app_sg" {
  name        = "buraqq-app-sg"
  description = "Allow application traffic only from ALB"
  vpc_id      = aws_vpc.buraqq_vpc.id

  ingress {
    description     = "Allow application traffic from ALB"
    from_port       = 5000
    to_port         = 5000
    protocol        = "tcp"
    security_groups = [aws_security_group.alb_sg.id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name    = "buraqq-app-sg"
    Project = "Buraqq-Drive"
  }
}

# Database Security Group
resource "aws_security_group" "database_sg" {
  name        = "buraqq-database-sg"
  description = "Allow PostgreSQL traffic only from application"
  vpc_id      = aws_vpc.buraqq_vpc.id

  ingress {
    description     = "Allow PostgreSQL from application"
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.app_sg.id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name    = "buraqq-database-sg"
    Project = "Buraqq-Drive"
  }
}

# Outputs
output "vpc_id" {
  value = aws_vpc.buraqq_vpc.id
}

output "public_subnet_ids" {
  value = aws_subnet.public[*].id
}

output "private_subnet_ids" {
  value = aws_subnet.private[*].id
}

resource "aws_default_security_group" "buraqq_default" {
  vpc_id = aws_vpc.buraqq_vpc.id

  ingress = []
  egress  = []

  tags = {
    Name    = "buraqq-restricted-default-sg"
    Project = "Buraqq-Drive"
  }
}
# ECR Repository - Frontend
resource "aws_ecr_repository" "frontend" {
  name                 = "buraqq-frontend"
  image_tag_mutability = "IMMUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }

  tags = {
    Name    = "buraqq-frontend"
    Project = "Buraqq-Drive"
  }
}

# ECR Repository - Backend
resource "aws_ecr_repository" "backend" {
  name                 = "buraqq-backend"
  image_tag_mutability = "IMMUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }

  tags = {
    Name    = "buraqq-backend"
    Project = "Buraqq-Drive"
  }
}
