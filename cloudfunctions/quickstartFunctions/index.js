const cloud = require("wx-server-sdk");
cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV,
});

const db = cloud.database();
// 获取openid
const getOpenId = async () => {
  // 获取基础信息
  const wxContext = cloud.getWXContext();
  return {
    // 兜底：确保返回值可序列化为字符串
    openid: wxContext.OPENID || "",
    appid: wxContext.APPID || "",
    unionid: wxContext.UNIONID || "",
  };
};

// 获取小程序二维码
const getMiniProgramCode = async () => {
  // 获取小程序二维码的buffer
  const resp = await cloud.openapi.wxacode.get({
    path: "pages/index/index",
  });
  const { buffer } = resp || {};
  if (!buffer) {
    throw new Error("wxacode.get 返回 buffer 为空，无法生成二维码图片。");
  }

  // 用 openid + 时间生成唯一文件名，避免每次生成覆盖同名文件
  const wxContext = cloud.getWXContext();
  const openid = wxContext.OPENID || "anonymous";
  const cloudPath = `tables_code/${openid}/code-${Date.now()}.png`;

  // 将图片上传云存储空间
  const upload = await cloud.uploadFile({
    cloudPath,
    fileContent: buffer,
  });
  return { fileID: upload && upload.fileID, cloudPath };
};

// ========== 业务：桌号二维码（数据库集合 tables）==========
/** scene 与首页解析约定：t=桌号，仅允许微信限制的可见字符，总长 <= 32 */
function buildSceneFromTableNo(tableNo) {
  const raw = String(tableNo).trim();
  // 对 scene 做字符清洗：只保留常见可见字符，避免微信校验失败
  const safe = raw.replace(
    /[^a-zA-Z0-9!#$&'()*+,/:;=?@.\-_~]/g,
    ""
  );
  if (!safe) {
    return { errMsg: "桌号含非法字符或为空（scene 仅支持字母数字及指定符号）" };
  }
  const scene = "t=" + safe;
  if (scene.length > 32) {
    return { errMsg: "桌号过长，scene 总长度不能超过 32 字符" };
  }
  return { scene };
}

// 生成桌号不限制小程序码，上传云存储并写入 tables 集合
const generateTableQr = async (event) => {
  const tableNo = event && event.tableNo;
  if (tableNo === undefined || tableNo === null || String(tableNo).trim() === "") {
    return { success: false, errMsg: "缺少 tableNo" };
  }

  const built = buildSceneFromTableNo(tableNo);
  if (built.errMsg) {
    return { success: false, errMsg: built.errMsg };
  }
  const { scene } = built;

  const envVersion = (event && event.envVersion) || "release";
  const checkPath = event && event.checkPath !== undefined ? event.checkPath : false;

  const resp = await cloud.openapi.wxacode.getUnlimited({
    page: "pages/index/index",
    scene,
    checkPath,
    envVersion,
  });

  const errcode = resp && resp.errcode !== undefined ? resp.errcode : resp.errCode;
  if (errcode !== undefined && errcode !== 0) {
    return {
      success: false,
      errMsg: (resp && (resp.errmsg || resp.errMsg)) || "getUnlimited failed",
      errcode,
    };
  }

  const buffer = resp && resp.buffer;
  if (!buffer) {
    return { success: false, errMsg: "未获取到二维码图片数据" };
  }

  const trimmed = String(tableNo).trim();
  const safeName = trimmed
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 40);

  const cloudPath = `tables/${safeName}_${Date.now()}.png`;
  const upload = await cloud.uploadFile({ cloudPath, fileContent: buffer });

  const existing = await db.collection("tables").where({ tableNo: trimmed }).limit(1).get();

  // 若已存在该桌号，更新二维码；否则新增一条
  if (existing.data.length) {
    const old = existing.data[0];
    if (old.qrCodeFileId) {
      try {
        await cloud.deleteFile({ fileList: [old.qrCodeFileId] });
      } catch (e) {
        // 旧文件可能已删除，忽略
      }
    }

    await db.collection("tables").doc(old._id).update({
      data: {
        tableNo: trimmed,
        qrCodeFileId: upload.fileID,
        scene,
        updatedAt: db.serverDate(),
      },
    });

    return {
      success: true,
      fileID: upload.fileID,
      cloudPath,
      _id: old._id,
      scene,
      updated: true,
    };
  }

  const addRes = await db.collection("tables").add({
    data: {
      tableNo: trimmed,
      qrCodeFileId: upload.fileID,
      scene,
      createdAt: db.serverDate(),
    },
  });

  return {
    success: true,
    fileID: upload.fileID,
    cloudPath,
    _id: addRes._id,
    scene,
    updated: false,
  };
};

exports.main = async (event, context) => {
  try {
    const type = event && typeof event.type === "string" ? event.type : "";

    if (type === "getOpenId") {
      return await getOpenId();
    }
    if (type === "getMiniProgramCode") {
      return await getMiniProgramCode();
    }
    if (type === "generateTableQr") {
      return await generateTableQr(event);
    }
    if (type === "selectTables") {
      return await db.collection("tables").get();
    }

    // 关键：无论入参是什么，都返回可序列化的对象
    return {
      errorCode: "UNKNOWN_TYPE",
      errorMessage: `Unknown event.type: ${type}`,
      receivedEvent: event || null,
    };
  } catch (err) {
    return {
      errorCode: "SERVER_ERROR",
      errorMessage:
        (err && err.message) ||
        (err ? String(err) : "Unknown server error"),
    };
  }
};
