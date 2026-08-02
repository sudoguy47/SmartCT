# 🎓 AI English Examination System

> A modern, web-based English Examination System designed for universities to conduct secure, automated, and efficient English assessments.

<p align="center">
  <strong>Built for educators • Designed for students • Ready for modern classrooms</strong>
</p>

---

## ✨ Overview

The AI English Examination System is a lightweight examination platform that enables instructors to create and manage English assessments while allowing students to complete randomized online exams with automatic evaluation and instant feedback.

The project emphasizes simplicity, fairness, and scalability, providing a clean foundation that can later be extended with AI-powered learning analytics and personalized recommendations.

---

## 🏗️ System Architecture

```text
                        ┌────────────────────┐
                        │    Admin Portal    │
                        └─────────┬──────────┘
                                  │
              ┌───────────────────┼───────────────────┐
              │                   │                   │
      Student Manager      Question Manager      Results Manager
              │                   │                   │
              └───────────────────┼───────────────────┘
                                  │
                           Examination Engine
                                  │
                 ┌────────────────┴────────────────┐
                 │                                 │
        Random Question Generator        Automatic Grading
                 │                                 │
                 └────────────────┬────────────────┘
                                  │
                           Student Portal
```

---

## 🚀 Key Features

### 👨‍🏫 Admin Portal

* Secure administrator authentication
* Dashboard overview
* Student management
* Excel-based student import
* Question bank management
* Manual question creation
* Excel question import
* Question editing and deletion
* Result management
* Search and filtering tools

---

### 👨‍🎓 Student Portal

* Student ID authentication
* Automatic student verification
* Randomized examination session
* Countdown timer
* MCQ and Fill in the Blank support
* Automatic submission
* Instant result generation
* Detailed answer review
* Correct answer explanations

---

### 🧠 Examination Engine

* Random question selection
* Balanced topic distribution
* Independent MCQ option shuffling
* Multiple accepted answers for Fill in the Blank
* Automatic score calculation
* Pass/Fail evaluation
* Reliable grading workflow

---

## 📂 Project Structure

```text
.
├── src
│   ├── components
│   ├── pages
│   ├── layouts
│   ├── hooks
│   ├── services
│   ├── utils
│   ├── types
│   ├── data
│   └── assets
│
├── public
├── docs
└── README.md
```

---

## ⚙️ Technology Stack

| Category      | Technology         |
| ------------- | ------------------ |
| Frontend      | React + TypeScript |
| Build Tool    | Vite               |
| Styling       | Tailwind CSS       |
| UI Components | shadcn/ui          |
| Backend       | Supabase           |
| Database      | PostgreSQL         |
| Deployment    | Vercel             |

---

## 🔄 Application Flow

```text
Student Login
      │
      ▼
Student Verification
      │
      ▼
Start Examination
      │
      ▼
Random Question Generation
      │
      ▼
Answer Submission
      │
      ▼
Automatic Evaluation
      │
      ▼
Result & Review
```

---

## 📊 Core Modules

* Authentication
* Student Management
* Question Bank
* Examination Engine
* Automatic Grading
* Result Management
* Excel Import System

---

## 📈 Roadmap

* AI-powered personalized learning feedback
* Topic-wise performance analysis
* Learning recommendations
* Advanced analytics dashboard
* Instructor insights
* Performance history
* Enhanced examination security

---

## 💻 Getting Started

### Install Dependencies

```bash
npm install
```

### Run Development Server

```bash
npm run dev
```

### Build for Production

```bash
npm run build
```

### Preview Production Build

```bash
npm run preview
```

---

## 🎯 Project Goals

* Provide a modern online examination experience.
* Simplify exam management for instructors.
* Deliver fair and randomized assessments.
* Reduce manual grading effort.
* Build a scalable platform for future AI-driven educational features.

---

## 🤝 Contributing

Contributions, suggestions, and improvements are welcome. Please open an issue or submit a pull request for discussion before making major changes.

---

## 📄 License

This project is developed for educational and academic purposes. Licensing may be updated as the project evolves.
