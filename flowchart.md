```mermaid
flowchart TD

%% 使用者流程
A[📱 掃描二維碼<br>Scan QR Code<br>→ Launch WeChat Applet] --> 
B[👤 選擇身份<br>Select Role<br>Logistics / Supplier / Visitor]
B --> 
C[📝 填寫基本資料<br>Fill Basic Info<br>Name, Phone, Purpose...]
C --> 
D[🧾 同意安全規定並上傳<br>Agree to Safety Rules<br>Upload Signature & IDs]

%% 雲端互動
D --> 
E[☁️ 雲函數處理提交<br>Cloud Function: Validate & Process Submission]
E --> 
F[(🗄️ 雲資料庫<br>Cloud Database: Store User Info & Event_Record)]
E --> 
G[🖼️ 雲儲存<br>Cloud Storage: Upload ID, License, Signature]

%% 管理員通知
F --> 
H[📩 發送通知給管理員<br>Send Notification to Manager<br>via Subscribe Message]
H --> 
I[👨‍💼 管理員登入小程序<br>Manager Logs in Mini Program<br>→ View Pending Event_Record]
I --> 
J{是否允許入廠？<br>Approve Entry?}
J -->|✅ 通過<br>Approve| K[✅ 更新Event_Record狀態=已核准<br>Update Status = Approved<br>Show Entry Status to User]
J -->|❌ 拒絕<br>Reject| L[❌ 更新Event_Record狀態=拒絕<br>Update Status = Rejected]

%% 入廠後流程
K --> 
M[🚪 入廠通行<br>Show Entry Status to User]

%% 出廠流程 - 物流
M --> N[📦 物流填寫貨運單<br>Logistics Fill Waybill<br>Select Event_Record]
N --> O[☁️ 雲函數生成貨運單<br>Generate Waybill PDF in Event_Record]
O --> P[👮 管理員審核物流出廠<br>Manager Approves Exit<br>Update Status = Checked Out]

%% 出廠流程 - 供應商/訪客
M --> Q[📩 發送出廠請求<br>Supplier / Visitor Requests Exit]
Q --> R[👮 管理員填寫出廠事由<br>Manager Fills Exit Reason<br>Update Event_Record Status]
R --> S[✅ 更新出廠狀態<br>Show Approved Exit Status to User]

%% 超級管理員與管理員
subgraph 管理員權限 / Manager Roles
    SM[👑 超級管理員<br>Receives All Notifications & Can Assign Manager Permissions]
    MGR[👨‍💼 管理員<br>Only Receives Notifications for Assigned Roles / Can Approve Entry/Exit]
end

%% 模板管理
subgraph 模板管理 / Template Management
    T1[📄 安全規範模板<br>Manager Uploads Template per Role]
    T2[📦 貨運單模板<br>Logistics Manager Uploads Template]
end

%% 工具標註區塊
subgraph 客戶端微信小程序 / WeChat Applet
    B
    C
    D
    N
    Q
end
subgraph 微信雲 / WeChat Cloud
    F
    G
    E
    H
    O
end
subgraph 管理後臺 / WeChat Applet
    I
    J
    K
    L
    P
    R
    S
    SM
    MGR
    T1
    T2
end
```
