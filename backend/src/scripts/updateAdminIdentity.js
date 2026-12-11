const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });
require("dotenv").config();

const db = require("../services/dbFailoverEngine");
const { COMPANY_NAME, COMPANY_LOGO_URL } = require("../config/companyIdentity");

async function updateAdminIdentity() {
  const result = await db.query(
    `UPDATE blog_posts
     SET author_name = $1,
         author_role = $2,
         author_avatar = $3
     WHERE author_name IS DISTINCT FROM $1
        OR author_role IS DISTINCT FROM $2
        OR author_avatar IS DISTINCT FROM $3;`,
    [COMPANY_NAME, "MCPA Construction & Supply", COMPANY_LOGO_URL]
  );

  console.log(`Updated company byline for ${result.rowCount} blog posts.`);
  process.exit(0);
}

updateAdminIdentity().catch((err) => {
  console.error("Error updating admin identity:", err);
  process.exit(1);
});
