# Primerjalnik Cen - Backend

link do aplikacije(backend): [https://backend-ubd7.onrender.com/](https://backend-ubd7.onrender.com/)


[![Node.js](https://img.shields.io/badge/Node.js-20.x-green?logo=node.js)](https://nodejs.org/) [![Express](https://img.shields.io/badge/Express-4.x-lightgrey?logo=express)](https://expressjs.com/) [![MongoDB](https://img.shields.io/badge/MongoDB-7.x-brightgreen?logo=mongodb)](https://www.mongodb.com/) 

This is the backend repository for the project Primerjalnik Cen, a price comparison website for cars. It provides a REST API for the frontend and handles data storage in MongoDB.

## Tech Stack

- Node.js
- Express
- MongoDB (Mongoose)

## Project Structure


## Installation & Setup

1. Clone the repository:

```bash
git clone https://github.com/EndavaOrg/backend.git
cd backend
```
Install dependencies:
```bash
npm install
```
add this to your .env file (on Render: Environment):
```bash
MONGO_URI=your_mongodb_connection_string
PORT=5000

# Firebase Admin (service account)
PROJECT_ID=...
CLIENT_EMAIL=...
PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"

# AI search (Gemini)
GOOGLE_GEMINI_API_KEY=...
GEMINI_MODEL=gemini-3.8-flash
GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite   # optional
GEMINI_TIMEOUT_MS=25000                      # optional

# Optional
ADMIN_UIDS=firebaseUid1,firebaseUid2          # who may add/edit/delete listings (POST/PUT/DELETE)
CORS_ORIGIN=https://frontend-14i1.onrender.com,http://localhost:5173
```
Start the backend
```bash
npm start
```
The backend will start on http://localhost:5000 by default.




## Features

- REST API for accessing car listings and vehicle data
- Support for Cars, Motorcycles, and Trucks
- AI-powered search integration (via LLM services)
- MongoDB database with Mongoose models
- Data crawling and import functionality (`importAutolinaCars.js`)
- Flexible architecture ready for future expansion

## API Endpoints

### Cars

- `POST /api/cars`  
  Add a new car to the database (admin only)

- `GET /api/cars`  
  Retrieve all cars

- `GET /api/cars/:id`  
  Retrieve a car by its ID

- `PUT /api/cars/:id`  
  Update a car by its ID (admin only)

- `DELETE /api/cars/:id`  
  Delete a car by its ID (admin only)

- `GET /api/cars/count`  
  Number of cars matching the filters (`{ count }`)

- `GET /api/cars/carquery/makes`  
  Retrieve list of car makes (from the database)

- `GET /api/cars/carquery/models?make=...`  
  Retrieve list of car models for a specific make (from the database)

### Motorcycles

- `POST /api/motorcycles`  
  Add a new motorcycle to the database (admin only)

- `GET /api/motorcycles/count`  
  Number of motorcycles matching the filters (`{ count }`)

- `GET /api/motorcycles`  
  Retrieve all motorcycles

- `GET /api/motorcycles/makes`  
  Retrieve list of motorcycle makes

- `GET /api/motorcycles/models?make=...`  
  Retrieve list of motorcycle models for a specific make

### Trucks

- `POST /api/trucks`  
  Add a new truck to the database (admin only)

- `GET /api/trucks/count`  
  Number of trucks matching the filters (`{ count }`)

- `GET /api/trucks`  
  Retrieve all trucks

- `GET /api/trucks/makes`  
  Retrieve list of truck makes

- `GET /api/trucks/models?make=...`  
  Retrieve list of truck models for a specific make

### Users

- `POST /api/users/register`  
  Register a user with Firebase

- `POST /api/users/login`  
  Login a user with Firebase

- `POST /api/users/loginWithGoogle`  
  Login a user with Google

- `GET /api/users/:id`  
  Retrieve a user by ID (only the user themself)

- `PUT /api/users/:id`  
  Update a user by ID (only the user themself)

- `DELETE /api/users/:id`  
  Delete a user by ID (only the user themself)

- `PUT /api/users/:userId/preferences`  
  Add preferences (only the user themself, `:userId` = Firebase UID)

- `GET /api/users/:userId/preferences/:vehicleType`  
  Preferences for car / motorcycle / truck

- `DELETE /api/users/:userId/preferences/:vehicleType/:index`  
  Delete one preference

### AI Search

- `POST /api/ai/search`  
  Perform AI-powered search on vehicles. Body `{ prompt }` (max 300 characters), response `{ vehicleType, results }`



Contributing
Pull requests are welcome. For major changes, please open an issue first to discuss what you would like to change.

Contact
Repository: https://github.com/FERIMaribor/backend

For any inquiries or suggestions, please contact the project maintainers via GitHub.









