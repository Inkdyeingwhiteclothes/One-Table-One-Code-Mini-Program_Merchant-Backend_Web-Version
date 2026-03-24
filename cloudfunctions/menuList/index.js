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

function sortDishes(dishes) {
  // 尝试按 sort 由小到大；若缺失则按 dishNo（字典序）兜底
  return (dishes || []).slice().sort((a, b) => {
    const as = a && a.sort !== undefined ? a.sort : null;
    const bs = b && b.sort !== undefined ? b.sort : null;
    if (as !== null && bs !== null && as !== "" && bs !== "") {
      const an = Number(as);
      const bn = Number(bs);
      if (Number.isFinite(an) && Number.isFinite(bn)) return an - bn;
    }
    const an = a && a.dishNo !== undefined ? a.dishNo : "";
    const bn = b && b.dishNo !== undefined ? b.dishNo : "";
    return safeString(an).localeCompare(safeString(bn), "zh-Hans-CN");
  });
}

exports.main = async (event = {}) => {
  const onlyActive = toBoolean(event.onlyActive, true);

  const catFilter = onlyActive ? { isActive: true } : {};
  const dishFilter = onlyActive ? { isActive: true } : {};

  try {
    const [catRes, dishRes] = await Promise.all([
      db.collection("dish_categories").where(catFilter).orderBy("categoryNo", "asc").get(),
      db.collection("dishes").where(dishFilter).get(),
    ]);

    const categories = catRes.data || [];
    const dishes = dishRes.data || [];

    const dishesByCategory = new Map();
    for (const dish of dishes) {
      const key = getDishCategoryNo(dish);
      if (!key) continue;
      if (!dishesByCategory.has(key)) dishesByCategory.set(key, []);
      dishesByCategory.get(key).push(dish);
    }

    const merged = categories.map((c) => {
      const key = safeString(c && c.categoryNo);
      const list = sortDishes(dishesByCategory.get(key) || []);
      return {
        categoryNo: c.categoryNo,
        name: c.name,
        dishes: list,
      };
    });

    return {
      success: true,
      categories: merged,
    };
  } catch (err) {
    return {
      success: false,
      errorMessage: (err && err.message) || String(err),
    };
  }
};

