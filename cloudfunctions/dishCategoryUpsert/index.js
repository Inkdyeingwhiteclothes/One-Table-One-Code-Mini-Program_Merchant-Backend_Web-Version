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

exports.main = async (event = {}) => {
  try {
    const id = safeString(event._id).trim();
    const categoryNo = safeString(event.categoryNo).trim();
    const name = safeString(event.name).trim();
    const isActive = toBoolean(event.isActive, true);

    if (!categoryNo) return { success: false, errorMessage: "缺少 categoryNo" };
    if (!name) return { success: false, errorMessage: "缺少 name" };

    const now = db.serverDate();
    const data = {
      categoryNo,
      name,
      isActive,
      updatedAt: now,
    };

    // 编辑场景：明确传 _id，必须更新当前记录，避免误新增
    if (id) {
      await db.collection("dish_categories").doc(id).update({ data });
      return { success: true, action: "updated", _id: id, categoryNo };
    }

    // 新增场景：允许按 categoryNo 幂等更新
    const existRes = await db.collection("dish_categories").where({ categoryNo }).limit(1).get();
    const exist = existRes && existRes.data && existRes.data[0];
    if (exist) {
      await db.collection("dish_categories").doc(exist._id).update({ data });
      return { success: true, action: "updated", _id: exist._id, categoryNo };
    }

    const addRes = await db.collection("dish_categories").add({
      data: {
        ...data,
        createdAt: now,
      },
    });

    return { success: true, action: "created", _id: addRes._id, categoryNo };
  } catch (err) {
    return { success: false, errorMessage: (err && err.message) || String(err) };
  }
};

