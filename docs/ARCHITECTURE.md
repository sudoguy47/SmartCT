# 🏛️ SmartCT AI English Examination System — Architecture Documentation

> **Complete System Architecture Specification & Visual Diagrams**  
> Covers Client Presentation, Security & Anti-Abuse Defenses, Business & Exam Engines, Data Persistence, and Cloud Infrastructure.

---

## 1. High-Level System Architecture Diagram

```mermaid
flowchart TB
    subgraph ClientLayer["🖥️ Presentation & Client Layer (React 19 + TypeScript + Tailwind CSS 4)"]
        direction TB
        subgraph StudentUI["👨‍🎓 Student Portal"]
            SP["StudentPortal\n(ID Auth & Verification)"]
            ER["ExamRunner\n(Fullscreen Proctored Engine)"]
            RV["ResultView\n(Instant Score & Review)"]
        end

        subgraph AdminUI["👨‍🏫 Admin Portal"]
            AL["AdminLogin & Password Reset\n(NIST Policy & Lockout)"]
            AD["AdminDashboardLayout\n(Role-Based Navigation)"]
            DO["DashboardOverview\n(Telemetry & Stats)"]
            SM["StudentManagement\n(CRUD & Excel Batch)"]
            QB["QuestionBank\n(MCQ, Fill-in-Blank, AI Gen)"]
            EC["ExamControl\n(Config & Pass Rules)"]
            ACM["AntiCheatMonitor\n(Live Violation Feeds)"]
            SAL["SecurityAuditLogs\n(Anomaly & Rate Alerts)"]
            RM["ResultsManagement\n(Grading & Export)"]
            AS["AdminSettings\n(Config & Sync)"]
        end

        subgraph SharedUI["🌐 Shared UI Components"]
            NAV["Navbar (Context-aware)"]
            TOAST["ToastContainer (Notifications)"]
            LAND["LandingPage (Hero & Portal Selector)"]
        end
    end

    subgraph SecurityLayer["🛡️ Security, Anti-Abuse & Anti-Cheat Layer"]
        direction TB
        AUTH["authService\n• NIST Password Validator\n• 5-Attempt Brute-Force Lockout\n• 30-Min Idle Session Monitor"]
        ABUSE["abuseProtectionService\n• Multi-Bucket Rate Limiters\n• Invisible Honeypot Trap\n• Human Speed Timing Trap (<300ms)"]
        VALID["inputValidator\n• XSS DOM Sanitizer\n• SQL/Command Injection Filter\n• CSV Formula Injection Shield"]
        CHEAT["fullscreenUtils & Anti-Cheat\n• Fullscreen Enforcer\n• Visibility/Tab-Switch Watcher\n• Clipboard & DevTools Trap"]
        SECLOG["securityLogger\n• Anomaly & Traffic Burst Detector\n• Sensitive Data Redaction [REDACTED]\n• JSON/CSV Telemetry Exporter"]
    end

    subgraph LogicLayer["⚙️ Core Business & Processing Engine Layer"]
        direction TB
        EXAM_ENG["examUtils (Examination Engine)\n• Balanced Topic Distribution (3 Topics)\n• Fisher-Yates MCQ Option Shuffle\n• Multiple-Alias Answer Evaluation\n• Automatic Score & Pass Calculation"]
        EXCEL_ENG["excelUtils (Data Processing)\n• Safe XLSX / CSV Parser\n• MIME & 5MB Size Validation\n• Header Mapping & Sanitization"]
        PDF_ENG["pdfUtils (Document Engine)\n• Client-side jsPDF Report Generation\n• Exam Certificate & Security Audit PDF"]
        AI_ENG["aiQuestionService (AI Engine)\n• Google Gemini API (@google/genai)\n• Structured Schema Generation\n• Offline Procedural Question Synthesizer"]
    end

    subgraph DataLayer["💾 Dual-Mode Data & Persistence Layer"]
        direction TB
        STORAGE["storageService & subscribeStorage\n(Active Reactive State & Storage Abstraction)"]
        
        subgraph CloudStorage["☁️ Primary: Supabase Cloud"]
            SUPA_CLIENT["supabaseClient (Secure API)"]
            SUPA_AUTH["Supabase Auth (JWT & Email)"]
            SUPA_DB["PostgreSQL Database\n(Students, Questions, Results, Config)"]
            SUPA_RLS["Row Level Security (RLS)\n& Audit Logging"]
        end

        subgraph LocalFallback["💻 Fallback: LocalStorage & Memory"]
            LOCAL_STORE["localStorage (Offline-First)\n• Local Students & Question Bank\n• Local Results & Exam Config\n• Mock Initial Data (initialData.ts)"]
        end
    end

    subgraph InfraLayer["🚀 Cloud Infrastructure & Edge Deployment"]
        VERCEL["Vercel Edge Hosting\n(HTTPS, HSTS 2-Year, CSP, Anti-Clickjacking)"]
        GEMINI_CLOUD["Google Gemini 2.5 Flash API\n(Generative AI Question Engine)"]
    end

    %% Wiring Connections
    StudentUI --> SecurityLayer
    AdminUI --> SecurityLayer
    SharedUI --> SecurityLayer

    SecurityLayer --> LogicLayer
    LogicLayer --> DataLayer

    STORAGE --> CloudStorage
    STORAGE -.->|Offline Fallback| LocalFallback
    AI_ENG --> GEMINI_CLOUD
    ClientLayer --> VERCEL
```

---

## 2. Student Examination Lifecycle & Anti-Cheat Architecture

```mermaid
sequenceDiagram
    autonumber
    actor Student as 👨‍🎓 Student
    participant Portal as StudentPortal.tsx
    participant Security as abuseProtectionService & inputValidator
    participant Exam as ExamRunner.tsx
    participant Proct as Anti-Cheat Monitor (fullscreenUtils)
    participant Engine as examUtils.ts
    participant Storage as storageService (Supabase / Local)
    participant Result as ResultView.tsx & pdfUtils

    Student->>Portal: Enters Student ID & Full Name
    Portal->>Security: Validate format & check Honeypot + Rate Limit
    Security-->>Portal: Passed Validation
    Portal->>Storage: Verify ID exists & check prior submission
    Storage-->>Portal: Student Validated (No duplicate submission)
    
    Portal->>Exam: Start Exam Session
    Exam->>Proct: Request Fullscreen Mode & Attach Proctored Listeners
    Proct-->>Exam: Fullscreen Active (Monitoring Tab/Blur/Keys)
    Exam->>Engine: generateExamSession(questionBank)
    Engine-->>Exam: 20 Questions (Balanced 3 Topics, Shuffled Options)

    loop Exam Taking (Timer Running)
        Student->>Exam: Selects MCQ / Types Fill-in-Blank
        alt Student switches tab or exits fullscreen
            Proct->>Exam: Violation Triggered (visibilitychange / blur)
            Exam->>Storage: Log Security Telemetry Event
            Exam->>Student: Show Warning Modal (Max Violations = 3)
        end
    end

    alt Student clicks Submit OR Timer Expires
        Exam->>Engine: evaluateExam(studentAnswers, questions)
        Engine-->>Exam: Score, Percentage, Pass/Fail, Breakdown
        Exam->>Storage: saveResult(examResult)
        Storage-->>Exam: Result Persisted
        Exam->>Result: Navigate to /result
        Result->>Student: Display Instant Score & Detailed Feedback
        Student->>Result: Download Certificate (pdfUtils)
    end
```

---

## 3. Administrator & Security Architecture Flow

```mermaid
flowchart LR
    subgraph AdminAuth["🔐 Authentication & Authorization"]
        A_LOGIN["AdminLogin"] --> A_POL["NIST Password Rules"]
        A_LOGIN --> A_BF["5-Attempt Brute Force Lockout"]
        A_LOGIN --> A_IDLE["30-Min Inactivity Auto-Logout"]
        A_LOGIN --> A_SUPA["Supabase Auth / Local Secret"]
    end

    subgraph AdminTabs["🎛️ Admin Dashboard Modules"]
        direction TB
        T1["📊 Dashboard Overview\n(Live KPIs & Pass Rates)"]
        T2["👥 Student Management\n(CRUD & Excel Batch Import)"]
        T3["📚 Question Bank\n(MCQ/Fill-in & AI Generator)"]
        T4["⚙️ Exam Control\n(Timer, Pass Mark, Roster Lock)"]
        T5["👁️ Anti-Cheat Monitor\n(Live Violation Tracker)"]
        T6["🛡️ Security Audit Logs\n(Anomaly & Burst Alert Exporter)"]
        T7["📋 Results Management\n(Grading Analysis & PDF/Excel)"]
    end

    subgraph Defenses["🛡️ Real-Time Defenses & Telemetry"]
        BURST["Traffic Burst Detector\n(>25 req / 5s Alert)"]
        FORMULA["Excel Formula Injection Defense\n(Prepends ' to formulas)"]
        REDACT["Sensitive Data Redaction\n(Tokens/Passwords -> [REDACTED])"]
    end

    A_SUPA --> AdminTabs
    AdminTabs --> Defenses
```

---

## 4. Multi-Layer Component Breakdown

| Layer | Primary Files / Modules | Core Responsibility |
|---|---|---|
| **Presentation (UI)** | `App.tsx`, `StudentPortal.tsx`, `ExamRunner.tsx`, `ResultView.tsx`, `AdminDashboardLayout.tsx`, `DashboardOverview.tsx`, `StudentManagement.tsx`, `QuestionBank.tsx`, `ExamControl.tsx`, `AntiCheatMonitor.tsx`, `SecurityAuditLogs.tsx`, `ResultsManagement.tsx` | Responsive, animated UI built with React 19, Tailwind CSS 4, Lucide icons, and Motion. |
| **Security & Anti-Abuse** | `authService.ts`, `abuseProtectionService.ts`, `inputValidator.ts`, `securityLogger.ts`, `fullscreenUtils.ts` | OWASP/NIST password enforcement, brute-force lockout, multi-bucket rate limiting, invisible honeypots, timing traps, XSS/SQLi sanitization, CSV formula escaping, proctored tab-switch monitoring, burst detection. |
| **Business Logic & AI** | `examUtils.ts`, `aiQuestionService.ts`, `excelUtils.ts`, `pdfUtils.ts` | 20-question balanced session generator, Fisher-Yates option randomization, multi-alias grading, Google Gemini AI integration with offline procedural fallback, Excel batch processing, PDF certificate generation. |
| **Data & Persistence** | `storageService.ts`, `supabaseClient.ts`, `supabase_schema.sql`, `initialData.ts` | Dual-mode persistence: cloud-ready Supabase PostgreSQL with RLS and instant local storage fallback with reactive subscriptions. |
| **Infrastructure & Edge** | `vercel.json`, `index.html`, `vite.config.ts` | Edge hosting, strict 2-year HSTS, CSP script whitelisting, anti-clickjacking frame restrictions, gzip/brotli compression. |
