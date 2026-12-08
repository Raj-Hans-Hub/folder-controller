# API Design - Folder Controller (v1)

## 1. Base URL

Development: http://localhost:5000/api/v1
Production:  https://api.foldercontroller.app/api/v1

## 2. Auth Endpoints (/auth)

POST   /auth/signup                  Initiate registration, send OTPs
POST   /auth/signup/verify           Verify OTPs, create account
POST   /auth/login                   Password check -> 2FA challenge
POST   /auth/login/verify            OTP -> tokens
POST   /auth/logout                  Revoke current session
POST   /auth/refresh                 Rotate refresh token
POST   /auth/forgot-password         Send reset OTP
POST   /auth/reset-password          Set new password
GET    /auth/sessions                List active sessions
DELETE /auth/sessions/:id            Revoke one session
GET    /auth/login-history           Recent logins

## 3. Users (/users)

GET    /users/me                     Profile
PATCH  /users/me                     Update profile
POST   /users/me/trusted-devices     Add trusted device
DELETE /users/me/trusted-devices/:id Remove trusted device

## 4. Devices (/devices)

GET    /devices                      List user's PCs
POST   /devices/register-token       Generate one-time agent install token
GET    /devices/:id                  Device detail
PATCH  /devices/:id                  Rename / disable
DELETE /devices/:id                  Deregister
POST   /devices/:id/rotate-secret    Rotate device secret

## 5. Folders (/folders)

GET    /folders?deviceId=            List monitored folders
POST   /folders                      Add folder (creates SyncJob)
PATCH  /folders/:id                  Update label / rules
POST   /folders/:id/pause            Pause monitoring
POST   /folders/:id/resume           Resume
DELETE /folders/:id                  Remove (data retained)
POST   /folders/:id/scan             Trigger reconciliation scan

## 6. Files (/files)

GET    /files?folderId=&path=        List contents
GET    /files/:id                    Metadata
GET    /files/:id/download           Signed download URL / stream
GET    /files/:id/preview            Text preview (limited size)
GET    /files/:id/stream             Range-enabled media stream
POST   /files/upload/init            Initiate upload
POST   /files/upload/complete        Finalize
POST   /files/folder                 Create folder
POST   /files/:id/rename             Rename
POST