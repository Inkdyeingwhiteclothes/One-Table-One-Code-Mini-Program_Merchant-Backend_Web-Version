const cloud = require("wx-server-sdk");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV,
});

const db = cloud.database();

function safeString(v) {
  return v === undefined || v === null ? "" : String(v);
}

function getDishCategoryNo(dish) {
  // 兼容历史字段：categoryID / categoryId
  return safeString((dish && (dish.categoryID !== undefined ? dish.categoryID : dish.categoryId)) || "");
}

exports.main = async (event = {}) => {
  try {
    const categoryNo = safeString(event.categoryNo).trim();
    if (!categoryNo) return { success: false, errorMessage: "缺少 categoryNo" };

    // 先查出分类文档
    const catRes = await db.collection("dish_categories").where({ categoryNo }).limit(1).get();
    const catDoc = catRes && catRes.data && catRes.data[0];

    // 级联删除菜品（兼容 dish.categoryID / dish.categoryId）
    const dishesRes = await db.collection("dishes").get();
    const allDishes = dishesRes && dishesRes.data ? dishesRes.data : [];
    const dishes = allDishes.filter((d) => getDishCategoryNo(d) === categoryNo);
    for (const d of dishes) {
      if (!d?._id) continue;
      await db.collection("dishes").doc(d._id).remove();
    }

    if (catDoc && catDoc._id) {
      await db.collection("dish_categories").doc(catDoc._id).remove();
      return { success: true, action: "deleted", categoryNo, deletedDishes: dishes.length };
    }

    // 分类不存在也算“删除成功”（幂等），返回已删除的菜品数
    return { success: true, action: "not_found_category", categoryNo, deletedDishes: dishes.length };
  } catch (err) {
    return { success: false, errorMessage: (err && err.message) || String(err) };
  }
};

