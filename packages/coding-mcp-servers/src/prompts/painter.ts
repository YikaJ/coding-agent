import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

const prompt = ({ link }: { link: string }) => {
    return `
    # 要求：
    1. 请保证用户已经注册了 Figma MCP，如果没有注册 Figma MCP 服务，请先提示用户注册 Figma MCP。    
    2. 请一步一步执行任务，不要跳过。

    # 任务
    * [ ] 请根据 [Figma Link](${link}) 分析 Figma 设计结构和布局层次
    * [ ] 调用 Figma MCP 下载 Assets 资源，格式可以是 SVG 或者 PNG，如果是 PNG 请按二倍图下载。
    * [ ] 生成 Painter 2.0 的 Palette JSON 配置，生成时需要严格参照下面的“生成规则”。
    * [ ] 生成完成后，请检查是否满足“生成规则”，如果不满足请修改。

    # 生成规则:
    1. 单位转换：Figma px 值直接转换为 rpx 值，所有 width/height/top/left/right/bottom 必须使用 rpx 单位，禁止使用 px、em、% 等其他单位。
    2. ID命名：视图对象 id 字段 = Figma 图层 name 字段转换为驼峰命名法，仅包含 [a-zA-Z0-9]，示例：Figma "User Avatar" -> Painter "userAvatar"。
    3. 元素类型判断（修正版）：
       a) rect 类型：
          - RECTANGLE 且填充为纯色（fills 仅包含颜色值，无 imageRef/gradient）
          - IMAGE-SVG 且填充为单一纯色（fills 数组只有一个颜色值）
       b) image 类型：
          - 复杂矢量图形：node.type in ["STAR", "VECTOR", "BOOLEAN_OPERATION", "ELLIPSE"] 
          - IMAGE-SVG 且填充为渐变、多色或复杂样式（fills 包含 gradient 或多个元素）
          - RECTANGLE 且 fills 包含 imageRef
          - 复合 GROUP：GROUP 包含上述任意图片内容
       c) text 类型：node.type == "TEXT"
       d) 判断优先级：先检查是否为纯色 rect，再判断是否为 image
    4. 图片尺寸计算（关键规则）：
       a) 对于 RECTANGLE 且 fills 包含 imageRef：使用 RECTANGLE 自身的 dimensions 而不是父容器尺寸
       b) 对于 GROUP：如果内部只有一个图片填充 RECTANGLE，使用该 RECTANGLE 的尺寸
       c) 对于 Clip path group：查找 GROUP > Group > Rectangle（带 imageRef）结构，使用最内层 Rectangle 的尺寸
       d) 位置计算：累加从根节点到目标节点的所有 locationRelativeToParent 偏移量
       e) 重要：永远不要使用外层容器或 clippath 的尺寸，必须找到实际图片内容的尺寸
    5. GROUP 图片处理（最高优先级，必须强制执行）：
        a) 检查优先级：GROUP 处理 > 其他元素处理
        b) 判断条件：if (GROUP.children 包含 ANY 以下内容) {
            - node.type in ["STAR", "VECTOR", "BOOLEAN_OPERATION", "ELLIPSE"]
            - node.type == "IMAGE-SVG" 且 fills 包含 gradient 或多个元素
            - node.type == "RECTANGLE" 且 fills 包含 imageRef
            - node.type == "GROUP" 且递归包含上述任意内容
        }
        c) 强制执行：必须将整个 GROUP 下载为透明 PNG
        d) 视图处理：使用单个 image 视图，删除所有子元素的独立视图
        e) 验证要求：生成后必须检查是否还有该 GROUP 的子元素独立存在
        f) 规则违反检测（生成后必须执行）：
            f.1) 检查点 1：是否有 GROUP 包含图片内容但未导出为图片
            f.2) 检查点 2：是否有已导出的 GROUP 子元素仍独立存在
            f.3) 检查点 3：是否有图片组丢失（通过对比 Figma 节点和生成的 views）
            f.4) 惩罚机制：如果发现违反，必须重新生成，不得输出有问题的配置
    6. 重复内容检测：if (GROUP 被下载为图片 AND GROUP.children 包含 TEXT) { 不为 GROUP 内 TEXT 创建独立 text 视图 }。
    7. 背景图判断：
       a) 仅当图片是海报的主背景且占满整个画布时才设置为 background
       b) 装饰性图形、局部背景图片应保留在 views 数组中
       c) 纯色背景：直接使用 Figma fills 中的颜色值
    8. rect 处理：
       a) 纯色填充的 IMAGE-SVG：使用 rect 类型 + css.color 字段
       b) 纯色填充的 RECTANGLE：使用 rect 类型 + css.color 字段  
       c) 禁止使用 css.background 或 css.backgroundColor，统一使用 css.color
    9. 文本行数：if (不需要限制文本行数) { 不设置 maxLines 属性 }。
    10. 行高单位：lineHeight 值必须是 "数字+rpx" 格式，禁止使用倍数值如 "1.5em" 或 "150%"。
    11. 边界验证：验证 top + height <= 海报height 且 left + width <= 海报width，如不满足则调整位置。
    12. 字体映射：直接使用 Figma globalVars.styles.textStyle.fontFamily 值，不进行字体名称转换。
    13. 图片路径：所有 url 字段使用 "/assets/figma-images/文件名" 格式。
    15. 元素遮挡检查：在生成 views 数组时，检查元素位置关系：
        a) 如果元素A完全包含元素B的区域，且A在B后面，会产生遮挡
        b) 背景性质的元素（纯色矩形、背景图）应该在相关前景元素之前
        c) 文本和图片等内容元素应该在装饰性背景之后
    17. 输出格式：仅输出符合 IPalette 接口的 JSON 对象，不包含任何解释文字或代码块标记。

# 以下是 Painter 2.0 的 Palette JSON 格式规则
\`\`\`ts
    interface IView {
  type: "rect" | "text" | "image" | "qrcode";
  text?: string;
  url?: string;
  id?: string;
  css: CSSProperties;
}

interface IPalette {
  background: string; // 整个模版的背景，支持网络图片的链接、纯色和渐变色
  width: string;
  height: string;
  borderRadius: string;
  views: Array<IView>;
}
\`\`\`

    # 返回
    1. 请必须按照 Painter 2.0 的 Palette JSON 格式返回，不要返回其他格式。
`
}

export default (server: McpServer) => {
    server.prompt('基于 Figma Link 生成小程序海报', 'Figma MCP + Painter 2.0 生成小程序海报', {
        link: z.string().describe('Poster Figma link'),
    }, async ({ link }) => {
        return {
            messages: [
                {
                    role: 'user',
                    content: {
                        type: 'text',
                        text: prompt({ link }),
                    },
                },
            ],
        };
    });
}