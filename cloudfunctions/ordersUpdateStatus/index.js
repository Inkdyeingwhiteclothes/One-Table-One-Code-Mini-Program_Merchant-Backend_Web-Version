const cloud = require("wx-server-sdk");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV,
});

const db = cloud.database();

function safeString(v) {
  return v === undefined || v === null ? "" : String(v);
}

function shouldSetPaidAt(payStatus) {
  const p = safeString(payStatus).toUpperCase();
  return p.includes("PAID");
}

function shouldSetCancelledAt(orderStatus) {
  const s = safeString(orderStatus).toUpperCase();
  return s.includes("CANCEL");
}

function shouldSetCompletedAt(orderStatus) {
  const s = safeString(orderStatus).toUpperCase();
  return s.includes("COMPLETE");
}

exports.main = async (event = {}) => {
  try {
    const orderId = safeString(event.orderId).trim();
    if (!orderId) {
      return { success: false, errorMessage: "缺少 orderId" };
    }

    const rowRes = await db.collection("orders").doc(orderId).get();
    const row = rowRes && rowRes.data;
    if (!row) {
      return { success: false, errorMessage: "未找到订单记录" };
    }

    const now = db.serverDate();

    const nextPayStatus = event.payStatus !== undefined ? safeString(event.payStatus).trim() : safeString(row.payStatus).trim();
    const nextOrderStatus =
      event.orderStatus !== undefined ? safeString(event.orderStatus).trim() : safeString(row.orderStatus).trim();

    const updateData = {
      updatedAt: now,
    };

    if (event.payStatus !== undefined) updateData.payStatus = nextPayStatus;
    if (event.orderStatus !== undefined) updateData.orderStatus = nextOrderStatus;

    // 按“新值”写入时间字段（不从客户端传时间，避免被篡改）
    if (event.payStatus !== undefined && shouldSetPaidAt(nextPayStatus)) {
      updateData.paidAt = now;
    }

    if (event.orderStatus !== undefined && shouldSetCancelledAt(nextOrderStatus)) {
      updateData.cancelledAt = now;
    }

    if (event.orderStatus !== undefined && shouldSetCompletedAt(nextOrderStatus)) {
      updateData.completedAt = now;
    }

    // 若客户端想回滚（例如从 PAID 改回 UNPAID），这里不主动清空时间字段
    // 通过 createdAt/updatedAt + 当前状态判断即可。

    await db.collection("orders").doc(orderId).update({ data: updateData });

    return {
      success: true,
      orderId,
      updated: updateData,
      nextPayStatus,
      nextOrderStatus,
    };
  } catch (err) {
    return {
      success: false,
      errorMessage: (err && err.message) || String(err),
    };
  }
};

