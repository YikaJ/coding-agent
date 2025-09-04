import { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

/**
 * 响应构建器接口
 */
export interface IResponseBuilder {
    buildSuccessResponse(data: any): CallToolResult;
    buildErrorResponse(error: string, additionalData?: any): CallToolResult;
}

/**
 * JSON响应构建器
 */
export class JsonResponseBuilder implements IResponseBuilder {
    
    public buildSuccessResponse(data: any): CallToolResult {
        return {
            content: [
                {
                    type: "text",
                    text: JSON.stringify(data, null, 2)
                }
            ]
        };
    }

    public buildErrorResponse(error: string, additionalData?: any): CallToolResult {
        const errorData = {
            error,
            status: "failed",
            ...additionalData
        };

        return {
            content: [
                {
                    type: "text",
                    text: JSON.stringify(errorData, null, 2)
                }
            ],
            isError: true
        } as unknown as CallToolResult;
    }
}

/**
 * 带状态快照的响应构建器
 */
export class StatefulResponseBuilder extends JsonResponseBuilder {
    
    constructor(private getStateSnapshot: () => any) {
        super();
    }

    public buildSuccessResponse(data: any): CallToolResult {
        const dataWithState = {
            ...data,
            stateSnapshot: this.getStateSnapshot()
        };
        return super.buildSuccessResponse(dataWithState);
    }

    public buildErrorResponse(error: string, additionalData?: any): CallToolResult {
        const additionalDataWithState = {
            ...additionalData,
            stateSnapshot: this.getStateSnapshot()
        };
        return super.buildErrorResponse(error, additionalDataWithState);
    }
}
