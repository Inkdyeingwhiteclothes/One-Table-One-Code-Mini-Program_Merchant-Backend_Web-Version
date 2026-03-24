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

function safeString(v) {
  return v === undefined || v === null ? "" : String(v);
}

function getDishCategoryNo(dish) {
  // 兼容历史字段：categoryID / categoryId / categoryNo
  if (!dish) return "";
  if (dish.categoryID !== undefined) return safeString(dish.categoryID);
  if (dish.categoryId !== undefined) return safeString(dish.categoryId);
  if (dish.categoryNo !== undefined) return safeString(dish.categoryNo);
  return "";
}

exports.main = async (event = {}) => {
  const onlyActive = toBoolean(event.onlyActive, true);
  const categoryNo = safeString(event.categoryNo).trim();

  const filter = onlyActive ? { isActive: true } : {};

  try {
    const res = await db.collection("dishes").where(filter).get();
    let list = res.data || [];
    if (categoryNo) {
      list = list.filter((dish) => getDishCategoryNo(dish) === categoryNo);
    }
    return {
      success: true,
      dishes: list,
    };
  } catch (err) {
    return {
      success: false,
      errorMessage: (err && err.message) || String(err),
    };
  }
};

