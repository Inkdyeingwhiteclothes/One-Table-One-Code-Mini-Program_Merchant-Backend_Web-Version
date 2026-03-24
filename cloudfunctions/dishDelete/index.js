const cloud = require("wx-server-sdk");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV,
});

const db = cloud.database();

function safeString(v) {
  return v === undefined || v === null ? "" : String(v);
}

exports.main = async (event = {}) => {
  try {
    const dishNo = safeString(event.dishNo).trim();
    if (!dishNo) return { success: false, errorMessage: "缺少 dishNo" };

    const res = await db.collection("dishes").where({ dishNo }).get();
    const docs = res && res.data ? res.data : [];
    let removed = 0;
    for (const d of docs) {
      if (!d?._id) continue;
      await db.collection("dishes").doc(d._id).remove();
      removed++;
    }

    return { success: true, action: "deleted", dishNo, removedCount: removed };
  } catch (err) {
    return { success: false, errorMessage: (err && err.message) || String(err) };
  }
};

