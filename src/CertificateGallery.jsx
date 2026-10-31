
import { useState } from "react";
import "./CertificateGallery.css";

const categories = [
  "All",
  "AI",
  "Cloud & DevOps",
  "Programming",
  "Cybersecurity",
  "IoT",
  "Academic Awards",
];

function CertificateGallery({ certificates = [] }) {
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [searchTerm, setSearchTerm] = useState("");
  const [previewCertificate, setPreviewCertificate] = useState(null);

  const filteredCertificates = certificates.filter((certificate) => {
    const matchesCategory =
      selectedCategory === "All" ||
      certificate.category === selectedCategory;

    const searchText = searchTerm.toLowerCase().trim();

    const matchesSearch =
      certificate.title.toLowerCase().includes(searchText) ||
      certificate.issuer.toLowerCase().includes(searchText) ||
      certificate.category.toLowerCase().includes(searchText);

    return matchesCategory && matchesSearch;
  });

  function getFileType(file = "") {
    const lowerFile = file.toLowerCase();

    if (lowerFile.endsWith(".pdf")) return "PDF";

    if (/\.(jpg|jpeg|png|webp|gif)$/i.test(lowerFile)) {
      return "IMAGE";
    }

    return "FILE";
  }

  return (
    <main className="gallery-page">
      <header className="gallery-header">
        <a className="gallery-back" href="/">
          ← Back to Portfolio
        </a>

        <p className="section-small-title">MY LEARNING JOURNEY</p>

        <h1>Certificate Gallery</h1>

        <p>
          Explore my certifications and continuous learning across
          artificial intelligence, cloud technologies, programming,
          and cybersecurity.
        </p>
      </header>

      <div className="gallery-search">
        <input
          type="text"
          placeholder="Search certificates by title, issuer, or category..."
          value={searchTerm}
          onChange={(event) => setSearchTerm(event.target.value)}
          aria-label="Search certificates"
        />
      </div>

      <nav
        className="gallery-filters"
        aria-label="Certificate categories"
      >
        {categories.map((category) => (
          <button
            key={category}
            type="button"
            className={
              selectedCategory === category ? "active" : ""
            }
            onClick={() => setSelectedCategory(category)}
          >
            {category}
          </button>
        ))}
      </nav>

      <p className="gallery-count">
        Showing {filteredCertificates.length} certificate(s)
      </p>

      <section className="gallery-grid">
        {filteredCertificates.length > 0 ? (
          filteredCertificates.map((certificate, index) => (
            <article
              className="gallery-card"
              key={`${certificate.title}-${index}`}
            >
              <div className="gallery-card-icon">
                <span>{getFileType(certificate.file)}</span>
              </div>

              <p className="gallery-category">
                {certificate.category}
              </p>

              <h2>{certificate.title}</h2>

              <p className="gallery-issuer">
                {certificate.issuer}
              </p>

              {certificate.date && (
                <p className="gallery-date">
                  Earned: {certificate.date}
                </p>
              )}

              {certificate.file ? (
                <button
                  type="button"
                  className="gallery-preview-button"
                  onClick={() => setPreviewCertificate(certificate)}
                >
                  Preview Certificate
                </button>
              ) : (
                <p className="gallery-date">
                  Certificate file not uploaded yet.
                </p>
              )}
            </article>
          ))
        ) : (
          <p className="gallery-empty">
            No certificates in this category yet.
          </p>
        )}
      </section>

      {previewCertificate && previewCertificate.file && (
        <div
          className="preview-overlay"
          onClick={() => setPreviewCertificate(null)}
        >
          <div
            className="preview-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="preview-modal-header">
              <h2>{previewCertificate.title}</h2>

              <button
                type="button"
                className="preview-close"
                onClick={() => setPreviewCertificate(null)}
                aria-label="Close certificate preview"
              >
                ×
              </button>
            </div>

            {previewCertificate.file.toLowerCase().endsWith(".pdf") ? (
              <iframe
                src={previewCertificate.file}
                title={previewCertificate.title}
                className="preview-frame"
              />
            ) : (
              <img
                src={previewCertificate.file}
                alt={previewCertificate.title}
                className="preview-image"
              />
            )}

            <a
              href={previewCertificate.file}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open in New Tab ↗
            </a>
          </div>
        </div>
      )}
    </main>
  );
}

export default CertificateGallery;
