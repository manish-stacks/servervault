// Creates a least-privilege application user (readWrite on servervault only).
db.getSiblingDB("servervault").createUser({ user: "sv", pwd: process.env.MONGO_APP_PASSWORD, roles: [{ role: "readWrite", db: "servervault" }] });
