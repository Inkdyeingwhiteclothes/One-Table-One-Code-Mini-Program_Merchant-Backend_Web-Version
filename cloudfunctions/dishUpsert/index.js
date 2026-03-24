const cloud = require("wx-server-sdk");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV,
});

const db = cloud.database();

function safeString(v) {
  return v === undefined || v === null ? "" : String(v);
}

function toBoolean(v, defaultVal = true) {
  if (v === undefined || v === null) return defaultVal;
  if (typeof v === "boolean") return v;
  const s = String(v).trim().toLowerCase();
  if (!s) return defaultVal;
  return s === "true" || s === "1" || s === "yes" || s === "on";
}

function safeNumber(v, fallback) {
  if (v === undefined || v === null || v === "") return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

exports.main = async (event = {}) => {
  try {
    const id = safeString(event._id).trim();
    const dishNo = safeString(event.dishNo).trim();
    const name = safeString(event.name).trim();
    const categoryId = safeString(event.categoryId).trim();
    const price = safeNumber(event.price, 0);
    const sort = safeNumber(event.sort, 0);
    const isActive = toBoolean(event.isActive, true);

    if (!dishNo) return { success: false, errorMessage: "缺少 dishNo" };
    if (!name) return { success: false, errorMessage: "缺少 name" };
    if (!categoryId) return { success: false, errorMessage: "缺少 categoryId" };

    const now = db.serverDate();
    const data = {
      dishNo,
      name,
      // 同时写入两种字段，兼容旧数据读取与新逻辑
      categoryId,
      categoryID: categoryId,
      price,
      sort,
      isActive,
      updatedAt: now,
    };

    // 编辑场景：明确传 _id 时，更新指定记录，避免误新增
    if (id) {
      await db.collection("dishes").doc(id).update({ data });
      return { success: true, action: "updated", _id: id, dishNo };
    }

    // 新增场景：允许按 dishNo 幂等更新
    const existRes = await db.collection("dishes").where({ dishNo }).limit(1).get();
    const exist = existRes && existRes.data && existRes.data[0];
    if (exist) {
      await db.collection("dishes").doc(exist._id).update({ data });
      return { success: true, action: "updated", _id: exist._id, dishNo };
    }

    const addRes = await db.collection("dishes").add({
      data: {
        ...data,
        createdAt: now,
      },
    });
    return { success: true, action: "created", _id: addRes._id, dishNo };
  } catch (err) {
    return { success: false, errorMessage: (err && err.message) || String(err) };
  }
};

