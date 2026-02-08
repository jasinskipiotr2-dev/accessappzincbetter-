// cloudfunctions/app/constants.js
const ROLE = {
  SUPER: "SUPER_ADMIN",
  SENIOR: "SENIOR_ADMIN",
  ADMIN: "ADMIN",
  USER: "USER"
};

const ALLOWED_ROLES = ["logistics", "supplier", "visitor"];

module.exports = {
  ROLE,
  ALLOWED_ROLES
};
