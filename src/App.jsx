import { useState } from "react";
import { useEffect } from "react";
import CertificateGallery from "./CertificateGallery";
import CertificateAdmin from "./assets/CertificateAdmin.jsx";
function App() {
  const [certificates, setCertificates] = useState(() => {
  const savedCertificates = localStorage.getItem("portfolioCertificates");

  if (savedCertificates) {
    try {
      return JSON.parse(savedCertificates);
    } catch {
      localStorage.removeItem("portfolioCertificates");
    }
  }

  return [
  {
  title: "Google AI Essentials",
  issuer: "Google · Coursera",
  category: "AI",
  date: "2025-10-14",
  file: "/Certificates/Google_AI_Essentials.pdf",
},
  {
    title: "Innovating with Google Cloud AI",
    issuer: "Google Cloud",
    category: "AI",
    file: "/Certificates/Innovating_with_Google_Cloud_AI.pdf",
  },
  {
    title: "Accredited Generative AI Fundamentals",
    issuer: "Databricks",
    category: "AI",
    file: "/Certificates/Databricks_Generative_AI.pdf",
  },
  {
    title: "Oracle Cloud Infrastructure AI Foundations",
    issuer: "Oracle University",
    category: "AI",
    file: "/Certificates/Oracle_AI_Foundations.pdf",
  },
  {
    title: "AI-Powered DevOps",
    issuer: "Kodekloud",
    category: "Cloud & DevOps",
    file: "/Certificates/AI_Powered_DevOps.pdf",
  },
  {
    title: "Linux for Absolute Beginners",
    issuer: "kodekloud",
    category: "Cloud & DevOps",
    file: "/Certificates/Linux_Absolute_Beginners.pdf",
  },
  {
    title: "Python Intermediate",
    issuer: "Sololearn",
    category: "Programming",
    file: "/Certificates/Python_Intermediate.pdf",
  },
  {
    title: "Java Intermediate",
    issuer: "Sololearn",
    category: "Programming",
    file: "/Certificates/Java_Intermediate.pdf",
  },
  {
    title: "Introduction to Cybersecurity",
    issuer: "Simplilearn",
    category: "Cybersecurity",
    file: "/Certificates/Introduction_to_Cybersecurity.pdf",
  },
  {
    title: "Introduction to Cryptography",
    issuer: "WOLFRAM U",
    category: "Cybersecurity",
    file: "/Certificates/Introduction_to_Cryptography.pdf",
  },
  {
    title: "Dean's Award List 2023",
    issuer: "The Open University of Sri Lanka",
    category: "Academic Awards",
    file: "/Certificates/Deans_Award_List_2023.jpeg",
  },
  {
    title: "Dean's Award List 2024",
    issuer: "The Open University of Sri Lanka",
    category: "Academic Awards",
    file: "/Certificates/Deans_Award_List_2024.jpeg",
  },

  ];
});

  const getLatestCertificates = (category) =>
    certificates
      .filter(
        (certificate) =>
          certificate.category === category &&
          certificate.approved !== false
      )
      .sort(
        (a, b) =>
          new Date(b.addedAt || b.date || 0) -
          new Date(a.addedAt || a.date || 0)
      )
      .slice(0, 4);

useEffect(() => {
  localStorage.setItem(
    "portfolioCertificates",
    JSON.stringify(certificates)
  );
}, [certificates]);

  if (window.location.pathname === "/certificates") {
  return <CertificateGallery certificates={certificates} />;
}

  if (window.location.pathname === "/admin") {
  return (
    <CertificateAdmin
      certificates={certificates}
      setCertificates={setCertificates}
    />
  );
  }
  return (
    <div>
      {/* Navbar */}
      <nav className="navbar">
        <div className="logo">GF</div>

        <div className="nav-links">
          <a href="#about">About</a>
          <a href="#skills">Skills</a>
          <a href="#projects">Projects</a>
          <a href="#experience">Experience</a>
          <a href="#education">Education</a>
          <a href="#leadership">Leadership</a>
          <a href="#certifications">Certifications</a>
          <a href="#contact">Contact</a>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="hero">
        <div className="hero-content">
          <p className="hero-small-title">Hello, I'm</p>

          <h1>
            Ganga<span> Fernando</span>
          </h1>

          <h2 className="hero-role">
            AI & Machine Learning | Data Analytics | Cloud Technologies
          </h2>

          <p className="hero-description">
            I build intelligent, data-driven solutions using artificial
            intelligence, machine learning, cloud technologies, and modern
            software engineering practices. I enjoy transforming complex
            data into practical solutions that solve real-world business problems.
          </p>

          <div className="hero-buttons">
            <a href="#projects" className="primary-button">
              View Projects
            </a>

            <a href="#contact" className="secondary-button">
              Contact Me
            </a>

            <a
              href="/GANGA FERNANDO.pdf"
              download
              className="secondary-button"
            >
              Download CV
            </a>
          </div>
        </div>

        <div className="hero-image">
          <div className="profile-placeholder">
            <img src="/profile.jpg" alt="Ganga Fernando" />
          </div>
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="about-section">
        <div className="about-content">
          <div className="about-heading">
            <p className="section-small-title">ABOUT ME</p>
            <h2>Building Intelligent Solutions</h2>
          </div>

          <div className="about-text">
            <p>
              I am an Information Technology undergraduate with a strong
              interest in Artificial Intelligence, Machine Learning, Data
              Analytics, and Cloud Technologies.
            </p>

            <p>
              I enjoy transforming complex data into meaningful insights and
              developing practical technology solutions that solve real-world
              business problems.
            </p>

            <p>
              My experience includes working with Python, Databricks, PySpark,
              machine learning, data visualization, and modern software
              development. I am continuously learning and improving my skills
              to build scalable and intelligent applications.
            </p>
          </div>
        </div>

        <div className="about-highlights">
          <div className="about-item">
            <h3>AI & ML</h3>
            <p>Intelligent solutions</p>
          </div>

          <div className="about-item">
            <h3>Data</h3>
            <p>Analytics & insights</p>
          </div>

          <div className="about-item">
            <h3>Cloud</h3>
            <p>Scalable technologies</p>
          </div>
        </div>
      </section>

      {/* Projects Section */}
      <section id="projects" className="projects-section">
        <div className="section-heading">
          <p className="section-small-title">MY WORK</p>

          <h2>Featured Projects</h2>

          <p>
            Here are some of the projects I have developed using AI,
            machine learning, data analytics, and software engineering.
          </p>
        </div>

        <div className="projects-grid">

          {/* Project 01 */}
          <div className="project-card">
            <span className="project-number">01</span>

            <h3>TAM Intelligence Platform</h3>

            <p>
              An AI-powered geospatial platform designed to identify
              high-potential telecommunications investment areas using
              population, housing, network, and commercial data.
            </p>

            <div className="project-tags">
              <span>Python</span>
              <span>Databricks</span>
              <span>PySpark</span>
              <span>Machine Learning</span>
            </div>

            <div className="project-links">
              <a
                href="https://github.com/2001Denvor/SLT_TAM_Project.git"
                target="_blank"
                rel="noreferrer"
              >
                GitHub →
              </a>
            </div>
          </div>

          {/* Project 02 */}
          <div className="project-card">
            <span className="project-number">02</span>

            <h3>Revenue PPTX Generator</h3>

            <p>
              An automated Python solution that processes financial Excel
              data and generates professional PowerPoint revenue reports.
            </p>

            <div className="project-tags">
              <span>Python</span>
              <span>Pandas</span>
              <span>Excel</span>
              <span>Automation</span>
            </div>

            <div className="project-links">
              <a
                href="https://github.com/2001Denvor/Revenu_pptx_Generation_Application.git"
                target="_blank"
                rel="noreferrer"
              >
                Backend GitHub →
              </a>

              <a
                href="https://github.com/2001Denvor/Revenue_PPTX_Frontend.git"
                target="_blank"
                rel="noreferrer"
              >
                Frontend GitHub →
              </a>
            </div>
          </div>

          {/* Project 03 */}
          <div className="project-card">
            <span className="project-number">03</span>

            <h3>Sri Lanka Energy Balance Dashboard</h3>

            <p>
              A data visualization project for analyzing energy production,
              consumption, imports, and overall energy balance.
            </p>

            <div className="project-tags">
              <span>Python</span>
              <span>Data Analytics</span>
              <span>Dashboard</span>
            </div>

            <div className="project-links">
              <a
                href="https://github.com/2001Denvor/Sri_Lanka_Energy_Balance_Dashboard.git"
                target="_blank"
                rel="noreferrer"
              >
                GitHub →
              </a>
            </div>
          </div>

          {/* Project 04 */}
          <div className="project-card">
            <span className="project-number">04</span>

            <h3>Gold Price Forecasting</h3>

            <p>
              A machine learning pipeline using historical market data
              and Random Forest regression to forecast gold prices.
            </p>

            <div className="project-tags">
              <span>Python</span>
              <span>Scikit-Learn</span>
              <span>Random Forest</span>
            </div>

            <div className="project-links">
              <a
                href="https://github.com/2001Denvor/Gold_Price_Prediction_System.git"
                target="_blank"
                rel="noreferrer"
              >
                GitHub →
              </a>
            </div>
          </div>

        </div>
      </section>

      {/* Skills Section */}
      <section id="skills" className="skills-section">
        <div className="section-heading">
          <p className="section-small-title">MY EXPERTISE</p>

          <h2>Skills & Technologies</h2>

          <p>
            Technologies and tools I use to build intelligent,
            data-driven, and scalable solutions.
          </p>
        </div>

        <div className="skills-grid">

          {/* AI & Machine Learning */}
          <div className="skill-card">
            <h3>AI & Machine Learning</h3>

            <div className="skill-list">
              <span>Python</span>
              <span>Machine Learning</span>
              <span>Scikit-learn</span>
              <span>Generative AI</span>
              <span>Prompt Engineering</span>
            </div>
          </div>

          {/* Data & Analytics */}
          <div className="skill-card">
            <h3>Data & Analytics</h3>

            <div className="skill-list">
              <span>Pandas</span>
              <span>NumPy</span>
              <span>PySpark</span>
              <span>SQL</span>
              <span>Power BI</span>
            </div>
          </div>

          {/* Cloud & Big Data */}
          <div className="skill-card">
            <h3>Cloud & Big Data</h3>

            <div className="skill-list">
              <span>Databricks</span>
              <span>Delta Lake</span>
              <span>ETL</span>
              <span>Cloud AI</span>
              <span>Data Engineering</span>
            </div>
          </div>

          {/* Software Engineering */}
          <div className="skill-card">
            <h3>Software Engineering</h3>

            <div className="skill-list">
              <span>React</span>
              <span>.NET</span>
              <span>REST APIs</span>
              <span>Git</span>
              <span>GitHub</span>
            </div>
          </div>

        </div>
      </section>

      {/* Experience Section */}
      <section id="experience" className="experience-section">
        <div className="section-heading">
          <p className="section-small-title">MY JOURNEY</p>

          <h2>Experience</h2>

          <p>
            My industry experience and practical exposure to technology,
            artificial intelligence, and software development.
          </p>
        </div>

        <div className="experience-container">

          {/* SLT */}
          <div className="experience-card">
            <div className="experience-date">2026</div>

            <div className="experience-content">
              <h3>Artificial Intelligence Intern</h3>

              <h4>Sri Lanka Telecom (SLT)</h4>

              <p>
                Worked on AI and data-driven solutions involving data
                engineering, analytics, and machine learning. Contributed to
                the development of a Telecom Addressable Market (TAM)
                Intelligence Platform to identify potential investment
                opportunities using geospatial and business data.
              </p>

              <div className="experience-tags">
                <span>Python</span>
                <span>Databricks</span>
                <span>PySpark</span>
                <span>Machine Learning</span>
                <span>Power BI</span>
              </div>
            </div>
          </div>

          {/* 99X */}
          <div className="experience-card">
            <div className="experience-date">Industry Exposure</div>

            <div className="experience-content">
              <h3>Industry Exposure Program</h3>

              <h4>99x Software</h4>

              <p>
                Gained practical exposure to professional software engineering
                practices, development workflows, modern technologies, and
                industry-oriented approaches to building software solutions.
              </p>

              <div className="experience-tags">
                <span>Software Engineering</span>
                <span>Development</span>
                <span>Industry Practices</span>
              </div>
            </div>
          </div>

        </div>
      </section>

      {/* Education Section */}
      <section id="education" className="education-section">
        <div className="section-heading">
          <p className="section-small-title">MY EDUCATION</p>
          <h2>Education</h2>
          <p>
            My academic background and continuous learning journey in
            information technology and emerging technologies.
          </p>
        </div>

        <div className="education-container">
          <div className="education-card">
            <div className="education-date">2023 – Present</div>

            <div className="education-content">
              <h3>Bachelor of Science Honours in Information Technology</h3>
              <h4>The Open University of Sri Lanka</h4>

              <p>
                Currently pursuing a Bachelor of Science Honours degree in
                Information Technology, with a strong interest in artificial
                intelligence, machine learning, data analytics, cloud
                technologies, and software engineering.
              </p>

              <div className="education-tags">
                <span>Information Technology</span>
                <span>Artificial Intelligence</span>
                <span>Machine Learning</span>
                <span>Data Analytics</span>
                <span>Cloud Technologies</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Leadership & Activities Section */}
      <section id="leadership" className="leadership-section">
        <div className="section-heading">
          <p className="section-small-title">LEADERSHIP & ACTIVITIES</p>
          <h2>Leadership & Activities</h2>
          <p>
            My involvement in university activities, leadership, teamwork,
            and professional development.
          </p>
        </div>

        <div className="leadership-container">
          <div className="leadership-card">
            <div className="leadership-date">2026 - Present</div>

            <div className="leadership-content">
              <h3>Executive Committee Member</h3>
              <h4>ITeam — Department of Computer Science</h4>
              <p>
                Faculty of Natural Sciences, The open University of Sri Lanka
              </p>

              <p>
                Contributing to university activities and initiatives while
                developing leadership, teamwork, communication, and organizational
                skills through active involvement in the ITeam community.
              </p>

              <div className="leadership-tags">
                <span>Leadership</span>
                <span>Teamwork</span>
                <span>Communication</span>
                <span>Organization</span>
              </div>
            </div>
          </div>
        </div>
      </section>    
      
      
      {/* Certifications Section */}
      <section id="certifications" className="certifications-section">
        <div className="section-heading">
          <p className="section-small-title">MY PROFESSIONAL DEVELOPMENT</p>
          <h2>Certifications & Achievements</h2>
          <p>
            Professional certifications and continuous learning in artificial
            intelligence, cloud technologies, and data science.
          </p>
        </div>

                {/* AI & ML */}
        <div className="certificate-group">
          <h3 className="certificate-group-title">AI & ML</h3>
          <div className="certificates-grid">
            {getLatestCertificates("AI").map((certificate) => (
              <div className="certificate-card" key={certificate.id || certificate.file || certificate.title}>
                <div className="certificate-icon">AI</div>
                <h3>{certificate.title}</h3>
                <p>{certificate.issuer}</p>
                {certificate.description && <p>{certificate.description}</p>}
                {certificate.file && (
                  <a href={certificate.file} target="_blank" rel="noopener noreferrer">
                    View Certificate ↗
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>

              {/* Cloud & DevOps */}
        <div className="certificate-group">
          <h3 className="certificate-group-title">Cloud & DevOps</h3>

          <div className="certificates-grid">
            {getLatestCertificates("Cloud & DevOps").map((certificate) => (
              <div
                className="certificate-card"
                key={certificate.file || certificate.title}
              >
                <div className="certificate-icon">DO</div>
                <h3>{certificate.title}</h3>
                <p>{certificate.issuer}</p>

                {certificate.file && (
                  <a
                    href={certificate.file}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    View Certificate ↗
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>

              {/* Programming */}
          <div className="certificate-group">
            <h3 className="certificate-group-title">Programming</h3>
            <div className="certificates-grid">
              {getLatestCertificates("Programming").map((certificate) => (
                <div className="certificate-card" key={certificate.id || certificate.file || certificate.title}>
                  <div className="certificate-icon">PY</div>
                  <h3>{certificate.title}</h3>
                  <p>{certificate.issuer}</p>
                  {certificate.description && <p>{certificate.description}</p>}
                  {certificate.file && (
                    <a href={certificate.file} target="_blank" rel="noopener noreferrer">
                      View Certificate ↗
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>

        {/* Cybersecurity */}
        <div className="certificate-group">
          <h3 className="certificate-group-title">Cybersecurity</h3>
          <div className="certificates-grid">
            {getLatestCertificates("Cybersecurity").map((certificate) => (
              <div className="certificate-card" key={certificate.id || certificate.file || certificate.title}>
                <div className="certificate-icon">CS</div>
                <h3>{certificate.title}</h3>
                <p>{certificate.issuer}</p>
                {certificate.description && <p>{certificate.description}</p>}
                {certificate.file && (
                  <a href={certificate.file} target="_blank" rel="noopener noreferrer">
                    View Certificate ↗
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Academic Achievements */}
        <div className="certificate-group">
          <h3 className="certificate-group-title">Academic Achievements</h3>
          <div className="certificates-grid">
            {getLatestCertificates("Academic Awards").map((certificate) => (
              <div className="certificate-card dean-award-card" key={certificate.id || certificate.file || certificate.title}>
                <div className="certificate-icon">🏆</div>
                <h3>{certificate.title}</h3>
                <p>{certificate.issuer}</p>
                {certificate.description && <p>{certificate.description}</p>}
                {certificate.file && (
                  <a href={certificate.file} target="_blank" rel="noopener noreferrer">
                    View Award ↗
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* IoT */}
        <div className="certificate-group">
          <h3 className="certificate-group-title">IoT</h3>
          <div className="certificates-grid">
            {getLatestCertificates("IoT").map((certificate) => (
              <div className="certificate-card" key={certificate.id || certificate.file || certificate.title}>
                <div className="certificate-icon">IoT</div>
                <h3>{certificate.title}</h3>
                <p>{certificate.issuer}</p>
                {certificate.description && <p>{certificate.description}</p>}
                {certificate.file && (
                  <a href={certificate.file} target="_blank" rel="noopener noreferrer">
                    View Certificate ↗
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* View All Certificates */}
        <div className="view-all-certificates">
          <a href="/certificates">
            View All Certificates →
          </a>
        </div>
      </section>



      {/* Contact Section */}
      <section id="contact" className="contact-section">
        <div className="contact-content">
          <p className="section-small-title">GET IN TOUCH</p>

          <h2>Let's Build Something Great</h2>

          <p className="contact-description">
            I'm always interested in discussing AI, machine learning,
            data analytics, software engineering, and new opportunities.
          </p>

          <div className="contact-links">

            <a
              href="mailto:sandeepanifer@gmail.com"
              className="contact-item"
            >
              <span>Email</span>
              <strong>sandeepanifer@gmail.com</strong>
            </a>

            <a
                href="https://www.linkedin.com/in/ganga-fernando-4707052aa"
                target="_blank"
                rel="noreferrer"
                className="contact-item"
  >
              <span>LinkedIn</span>
              <strong>Connect with me</strong>
            </a>

            <a
              href="https://github.com/2001Denvor"
              target="_blank"
              rel="noreferrer"
              className="contact-item"
            >
              <span>GitHub</span>
              <strong>View my projects</strong>
            </a>

          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="footer">
        <p>© 2026 Ganga Fernando. All rights reserved.</p>
      </footer>
    </div>
  );
}

export default App;