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
    const orderId = safeString(event.orderId).trim();
    if (!orderId) return { success: false, errorMessage: "缺少 orderId" };

    // 直接按 _id 删除
    await db.collection("orders").doc(orderId).remove();

    return { success: true, orderId, deleted: true };
  } catch (err) {
    return { success: false, errorMessage: (err && err.message) || String(err) };
  }
};

