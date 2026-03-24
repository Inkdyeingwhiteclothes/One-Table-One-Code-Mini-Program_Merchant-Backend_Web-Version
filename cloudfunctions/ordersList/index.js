const cloud = require("wx-server-sdk");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV,
});

const db = cloud.database();

function safeString(v) {
  return v === undefined || v === null ? "" : String(v);
}

function safeNumber(v, fallback) {
  if (v === undefined || v === null || v === "") return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function normalizePage(n, fallback) {
  const nn = safeNumber(n, fallback);
  return nn >= 1 ? nn : fallback;
}

exports.main = async (event = {}) => {
  try {
    const page = normalizePage(event.page, 1);
    const pageSize = normalizePage(event.pageSize, 20);
    const skip = (page - 1) * pageSize;

    // openid 可选：小程序侧用当前上下文；后台侧可显式传 openid
    const currentOpenid = safeString(cloud.getWXContext().OPENID).trim();
    const openid = safeString(event.openid).trim() || currentOpenid;

    const tableNo = safeString(event.tableNo).trim();
    const orderStatus = safeString(event.orderStatus).trim();
    const payStatus = safeString(event.payStatus).trim();

    const filter = {};
    if (tableNo) filter.tableNo = tableNo;
    if (openid) filter.openid = openid;
    if (orderStatus) filter.orderStatus = orderStatus;
    if (payStatus) filter.payStatus = payStatus;

    const query = db.collection("orders").where(filter).orderBy("createdAt", "desc").skip(skip).limit(pageSize);
    const res = await query.get();

    return {
      success: true,
      data: res.data || [],
      page,
      pageSize,
    };
  } catch (err) {
    return {
      success: false,
      errorMessage: (err && err.message) || String(err),
    };
  }
};

