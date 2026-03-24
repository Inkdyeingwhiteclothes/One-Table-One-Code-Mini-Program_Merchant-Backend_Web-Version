const cloud = require("wx-server-sdk");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV,
});

const db = cloud.database();

function toBoolean(v, defaultVal) {
  if (v === undefined || v === null) return defaultVal;
  if (typeof v === "boolean") return v;
  const s = String(v).trim().toLowerCase();
  if (!s) return defaultVal;
  return s === "true" || s === "1" || s === "yes" || s === "on";
}

exports.main = async (event = {}) => {
  const onlyActive = toBoolean(event.onlyActive, true);

  try {
    const filter = onlyActive ? { isActive: true } : {};
    const res = await db.collection("dish_categories").where(filter).orderBy("categoryNo", "asc").get();

    return {
      success: true,
      categories: res.data || [],
    };
  } catch (err) {
    return {
      success: false,
      errorMessage: (err && err.message) || String(err),
    };
  }
};

