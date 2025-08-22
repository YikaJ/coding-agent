import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';



// 有感发花
const getFlowersPrompt = () => {
    return `
    你是一个经验丰富的微信小程序开发者，擅长使用微信小程序的 API 和组件。

    这次的需求是需要对接腾讯公益的小红花，实现发花和领取微信小红花状态功能。
    \`\`\`
    有感发花的路径和参数
    跳转路径
    pages/flower-integral/get-flowers/main
    跳转 Query 参数
    参数	类型	必填	说明
    appid	string	必填	应用 id，由开放平台分配给应用的唯一 ID
    timestamp	int	必填	时间戳，单位 s
    nonce	string	必填	随机值，可以是数字和字母的组合；长度 32 位
    trans_code	string	必填	业务订单号
    exchange_id	string	必填	使用 PreTry 接口换回来的预发花订单 ID
    sign	string	必填	使用应用的密钥，通过 HMAC-SHA256 算法签名后，得出的结果；此处计算签名需要以上全部参数都参与（不包括 spmet 参数）
    spmet	string	必填	来源：申请接入时分配
    business_id	string	必填	小红花业务值：申请接入时分配
    cooperate_type	string	必填	合作类型：1=有感发花自动领取并打开领取特殊微信状态弹窗

    无感发花的路径和参数
    跳转路径
    pages/flower-integral/index/main

    跳转 Query 参数
    参数	类型	必填	说明
    business_id	string	必填	小红花业务值：申请接入时分配
    receive_trans_code	string	非必填	发花业务订单号（如果不传订单号，则跳转后会判断用户历史是否获得过该业务的小红花，是则也可以设置微信状态）
    \`\`\`

    规则：
    1. 请不要增加额外逻辑，只需要辅助用户如何触发发花流程。
    2. 无法查询发花状态，请不要辅助用户查询发花状态。
    3. 需要重点提示用户，哪些参数和代码需要用户后续完成。
    4. 优化代码格式输出

    用户后续需要完成以下工作：
    1. 完成修改替换 MOCK_GET_XHH_PARAMS 接口，实现获取小红花参数。
    2. 需要修改 envVersion，确定是具体使用什么版本。 


    以下是基本代码示例，请根据实际情况进行修改：
    ${CODE_TEMPLATE}
    `
}

export default (server: McpServer) => {
    server.prompt('接入小红花', '完成微信小红花的接入，支持无感发花/有感发花，领取微信小红花状态', async () => {
        return {
            messages: [
                {
                    role: 'user',
                    content: {
                        type: 'text',
                        text: getFlowersPrompt(),
                    },
                },
            ],
        };
    });
}

const CODE_TEMPLATE = `
// 模拟获取小红花参数
async function MOCK_GET_XHH_PARAMS() {
    return {
        data: {
            has_feel: true,
            jump_param: {
                appid: 'wxfdcee92a299bcaf1', // 腾讯公益固定 AppId
                timestamp: 1719000000, // 时间戳，单位 s
                exchange_id: '1234567890', // 使用 PreTry 接口换回来的预发花订单 ID
                nonce: '1234567890', // 随机值，可以是数字和字母的组合；长度 32 位
                sign: '1234567890', // 使用应用的密钥，通过 HMAC-SHA256 算法签名后，得出的结果；此处计算签名需要以上全部参数都参与（不包括 spmet 参数）
                spmet: '1234567890', // 来源：申请接入时分配
                business_id: '1234567890', // 小红花业务值：申请接入时分配
                cooperate_type: '1', // 合作类型：1=有感发花自动领取并打开领取特殊微信状态弹窗
            }
        }
    }
}

async onGetFlower() {
    try {
    // TODO: 请判断什么时候使用 release 正式环境 / trial 体验版 / develop 开发版
    const envVersion = 'release' 
    let path = ''
    let params = {}

    // 获取小红花码启动参数
    const launchOptions = wx.getLaunchOptionsSync()
    const xhh_qrcode_id = launchOptions.query.xhh_qrcode_id
    
    // TODO：需要配合后台完成 getXhhParams 接口
    const res = await MOCK_GET_XHH_PARAMS({
        "some_business_data": "一些业务参数用于判断能否发花",
        "xhh_qrcode_id": xhh_qrcode_id,
    })

    // has_feel 是否为有感发花
    // 有感发花挑战地址为：pages/flower-integral/get-flowers/main
    // 无感发花挑战地址为：pages/flower-integral/index/main
    const {
        has_feel,
        jump_param = {}
    } = res.data || {}

    // 有感发花
    if (has_feel) {
        path = 'pages/flower-integral/get-flowers/main'
        params = {...jump_param};
    }
    // 无感发花
    else {
        path = 'pages/flower-integral/index/main'
        params = {
        business_id: jump_param.business_id,
        };
    }
    const search = Object.keys(params).filter(key => params[key] !== undefined && params[key] !== null)
        .map(key => \`\${encodeURIComponent(key)}=\${encodeURIComponent(params[key])}\`)
        .join('&');
    wx.openEmbeddedMiniProgram({
        appId: "wxfdcee92a299bcaf1", // 腾讯公益固定 AppId
        path: \`\${path}?\${search}\`,
        envVersion
    })
    } catch (error) {
    wx.showToast({
        title: error.message,
        icon: 'error',
        duration: 2000
    })
    }
}
`