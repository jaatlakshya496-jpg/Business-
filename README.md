# Sainex LED TV

**Smart LED TV Sales & Customer Service Platform**

Sainex LED TV is a web-based platform designed to simplify LED TV enquiries, customer applications, product information, and application management through a centralized digital system.

## 🚀 Project Overview

The platform aims to provide customers with a convenient way to explore LED TV offerings, submit enquiries, apply for available offers, and track their application status.

## ✨ Key Features

- 📺 LED TV product information
- 📝 Online customer application
- 👤 Customer account management
- 📋 Application status management
- 📊 Application status tracking
- 🎁 Offer and exchange information
- 🔐 Secure authentication
- 🛠️ Admin dashboard
- 📱 Responsive user interface

## 🏗️ Technology Stack

The exact technologies and versions should be verified against the current repository configuration.

- Frontend: Existing project framework
- Backend: Existing server implementation
- Database: Configured database provider
- Authentication: Configured authentication provider
- Deployment: Configured hosting platform

## 📁 Project Structure

```text
Business/
├── src/
│   ├── components/
│   ├── pages/
│   └── ...
├── public/
├── server.ts
├── package.json
├── README.md
└── ...
```

*The structure above is illustrative. Refer to the actual repository for complete folders.*

## ⚙️ Local Setup

### 1. Clone the repository

```bash
git clone https://github.com/jaatlakshya496-jpg/Business-.git
```

### 2. Open the project

```bash
cd Business-
code .
```

### 3. Install dependencies

```bash
npm install
```

### 4. Configure environment variables

Create a `.env` file using the required variable names from `.env.example`.

Never commit passwords, API keys, database credentials or private tokens.

### 5. Start development

Use the development command defined in `package.json`.

## Production persistence and secrets

Before deploying, apply `supabase/migrations/20261225080000_business_persistence.sql` to the configured Supabase project. The migration creates a service-role-only application table and a private storage bucket reserved for previously stored application records; customer document uploads are disabled on the website. Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_STORAGE_BUCKET` in the hosting provider; never commit the service-role key. Production admin access is restricted to the GitHub account `jaatlakshya496-jpg`; passcode login is disabled.

Set `SESSION_SECRET` to a cryptographically random value of at least 32 characters. Production startup intentionally fails if the session secret, GitHub OAuth credentials, or Supabase persistence configuration is missing. Before switching a running deployment to durable storage, export and import its in-memory application records; Git pushes do not preserve runtime data.

## 🔒 Security

- Protected customer information
- Secure authentication and authorization
- Private access to previously stored records
- Server-side input validation
- Environment-based secret management

Security features must be verified against the actual implementation before being considered production-ready.

## 🛣️ Future Improvements

- Improved customer dashboard
- Real-time application updates
- Enhanced application management
- Better admin analytics
- Verified payment integration
- Performance and security improvements

## 📌 Project Status

Active development.

Features and integrations are subject to implementation and verification.

## 👨‍💻 Developer

**Lakshya Malik**

GitHub: https://github.com/jaatlakshya496-jpg

---

⭐ If you find this project interesting, consider giving the repository a star.
