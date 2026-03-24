const cloud = require("wx-server-sdk");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV,
});

const db = cloud.database();

function safeString(v) {
  return v === undefined || v === null ? "" : String(v);
}

function safeNumber(v, fallback = 0) {
  if (v === undefined || v === null) return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function computeAmountFromItems(items) {
  if (!Array.isArray(items) || items.length === 0) return 0;

  let sum = 0;

  // 支持两种结构：
  // 1) 扁平数组：每 7 位一组，索引 5 为 amount
  // 2) 嵌套数组：每项为 7 位数组，索引 5 为 amount
  if (Array.isArray(items[0])) {
    for (const group of items) {
      if (!Array.isArray(group)) continue;
      const amount = safeNumber(group[5], 0);
      sum += amount;
    }
    return sum;
  }

  if (items.length % 7 !== 0) {
    // 不符合 7 位分组，尽量按索引 5/12/19... 取值兜底
    for (let i = 0; i + 5 < items.length; i += 7) {
      const amount = safeNumber(items[i + 5], 0);
      sum += amount;
    }
    return sum;
  }

  for (let i = 0; i < items.length; i += 7) {
    const amount = safeNumber(items[i + 5], 0);
    sum += amount;
  }

  return sum;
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

async function increaseTableOrderCount(tableNo, now) {
  const trimmedTableNo = safeString(tableNo).trim();
  console.log('[increaseTableOrderCount] 开始处理桌号:', trimmedTableNo);
  if (!trimmedTableNo) return { success: false, reason: "empty_table_no" };

  try {
    const tableRes = await db.collection("tables").where({ tableNo: trimmedTableNo }).limit(1).get();
    console.log('[increaseTableOrderCount] 查询 tables 结果:', JSON.stringify(tableRes));
    const current = tableRes && tableRes.data && tableRes.data[0];

    if (current && current._id) {
      const prevCount = safeNumber(current.ordercout, 0);
      const nextCount = prevCount + 1;
      console.log(`[increaseTableOrderCount] 更新已有桌号: _id=${current._id}, 原计次=${prevCount}, 新计次=${nextCount}`);

      const updateRes = await db.collection("tables").doc(current._id).update({
        data: {
          ordercout: nextCount,
          updatedAt: now,
        },
      });
      console.log('[increaseTableOrderCount] 更新操作结果:', JSON.stringify(updateRes));
      return { success: true, action: "updated", tableId: current._id, ordercout: nextCount };
    }

    console.log('[increaseTableOrderCount] 未找到匹配桌号，尝试创建新记录');
    const addRes = await db.collection("tables").add({
      data: {
        tableNo: trimmedTableNo,
        ordercout: 1,
        createdAt: now,
        updatedAt: now,
      },
    });
    console.log('[increaseTableOrderCount] 创建新记录结果:', JSON.stringify(addRes));
    return { success: true, action: "created", tableId: addRes._id, ordercout: 1 };
  } catch (err) {
    console.error('[increaseTableOrderCount] 执行异常:', err);
    throw err;
  }
}

exports.main = async (event = {}) => {
  try {
    const tableNo = safeString(event.tableNo).trim();
    if (!tableNo) {
      return { success: false, errorMessage: "缺少 tableNo" };
    }

    const items = event.items;
    if (!Array.isArray(items) || items.length === 0) {
      return { success: false, errorMessage: "缺少 items" };
    }

    // 小程序订单由小程序端创建，云端从上下文获取 openid
    const wxContext = cloud.getWXContext();
    const openid = safeString(wxContext.OPENID).trim();

    const payStatus = safeString(event.payStatus).trim() || "UNPAID";
    const orderStatus = safeString(event.orderStatus).trim() || "CREATED";
    const orderType = safeString(event.orderType).trim() || "DINE_IN";
    const scene = safeString(event.scene).trim();

    const discountAmount = event.discountAmount === undefined || event.discountAmount === null ? 0 : safeNumber(event.discountAmount, 0);

    const computedAmount = computeAmountFromItems(items);
    const totalAmount =
      event.totalAmount === undefined || event.totalAmount === null || event.totalAmount === ""
        ? computedAmount
        : safeNumber(event.totalAmount, computedAmount);

    const now = db.serverDate();

    const data = {
      tableNo,
      openid,
      items,
      totalAmount,
      discountAmount,
      payStatus,
      orderStatus,
      orderType,
      scene,
      createdAt: now,
      updatedAt: now,
    };

    // 按“新状态”写入时间字段
    if (shouldSetPaidAt(payStatus)) data.paidAt = now;
    if (shouldSetCancelledAt(orderStatus)) data.cancelledAt = now;
    if (shouldSetCompletedAt(orderStatus)) data.completedAt = now;

    const addRes = await db.collection("orders").add({ data });
    console.log('[main] 订单创建成功, _id:', addRes._id);

    let tableCounter;
    try {
      console.log('[main] 准备调用 increaseTableOrderCount, tableNo:', tableNo);
      tableCounter = await increaseTableOrderCount(tableNo, now);
      console.log('[main] increaseTableOrderCount 返回结果:', JSON.stringify(tableCounter));
    } catch (e) {
      console.error('[main] increaseTableOrderCount 执行失败:', e);
      tableCounter = {
        success: false,
        reason: (e && e.message) || String(e),
      };
    }

    const result = {
      success: true,
      orderId: addRes._id,
      _id: addRes._id,
      tableCounter,
    };
    console.log('[main] 最终返回结果:', JSON.stringify(result));
    return result;
  } catch (err) {
    return {
      success: false,
      errorMessage: (err && err.message) || String(err),
    };
  }
};

