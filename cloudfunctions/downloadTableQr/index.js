const cloud = require("wx-server-sdk");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV,
});

const db = cloud.database();

exports.main = async (event) => {
  try {
    const tableNo =
      event && event.tableNo !== undefined && event.tableNo !== null
        ? String(event.tableNo).trim()
        : "";

    if (!tableNo) {
      return {
        success: false,
        errorMessage: "缺少 tableNo",
      };
    }

    const res = await db.collection("tables").where({ tableNo }).limit(1).get();
    const row = res && res.data && res.data[0];

    if (!row) {
      return {
        success: false,
        errorMessage: "未找到该桌号记录",
      };
    }

    if (!row.qrCodeFileId) {
      return {
        success: false,
        errorMessage: "该桌号还没有二维码，请先生成",
      };
    }

    return {
      success: true,
      tableNo: row.tableNo,
      scene: row.scene || "",
      fileID: row.qrCodeFileId,
    };
  } catch (err) {
    return {
      success: false,
      errorMessage: (err && err.message) || String(err),
    };
  }
};
