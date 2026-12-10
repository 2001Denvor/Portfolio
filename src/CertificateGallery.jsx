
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

function getFileType(certificate = {}) {
  const file = String(certificate.file || "").toLowerCase();
  const mimeType = String(certificate.mimeType || "").toLowerCase();

  if (mimeType === "application/pdf" || /\.pdf(\?|#|$)/i.test(file)) {
    return "PDF";
  }

  if (
    mimeType.startsWith("image/") ||
    /\.(jpg|jpeg|png|webp|gif)(\?|#|$)/i.test(file)
  ) {
    return "IMAGE";
  }

  return "FILE";
}

function CertificateGallery({ certificates = [] }) {
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [searchTerm, setSearchTerm] = useState("");
  const [previewCertificate, setPreviewCertificate] = useState(null);

  const filteredCertificates = certificates.filter((certificate) => {
    const category = String(certificate.category || "");
    const title = String(certificate.title || "");
    const issuer = String(certificate.issuer || "");

    const matchesCategory =
      selectedCategory === "All" ||
      category === selectedCategory;

    const searchText = searchTerm.toLowerCase().trim();

    const matchesSearch =
      title.toLowerCase().includes(searchText) ||
      issuer.toLowerCase().includes(searchText) ||
      category.toLowerCase().includes(searchText);

    return matchesCategory && matchesSearch;
  });

  return (
    <main className="gallery-page">
      <header className="gallery-header">
        <a className="gallery-back" href="/">
          ← Back to Portfolio
        </a>

        <p className="section-small-title">
          MY LEARNING JOURNEY
        </p>

        <h1>Certificate Gallery</h1>

        <p>
          Explore my certifications and continuous learning across
          artificial intelligence, cloud technologies, programming,
          and cybersecurity.
        </p>
      </header>

      {/* Search */}
      <div className="gallery-search">
        <input
          type="text"
          placeholder="Search certificates by title, issuer, or category..."
          value={searchTerm}
          onChange={(event) => setSearchTerm(event.target.value)}
          aria-label="Search certificates"
        />
      </div>

      {/* Category Filters */}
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

      {/* Certificate Count */}
      <p className="gallery-count">
        Showing {filteredCertificates.length} certificate(s)
      </p>

      {/* Certificate Cards */}
      <section className="gallery-grid">
        {filteredCertificates.length > 0 ? (
          filteredCertificates.map((certificate, index) => (
            <article
              className="gallery-card"
              key={
                certificate.driveFileId ||
                certificate.id ||
                `${certificate.title || "certificate"}-${index}`
              }
            >
              <div className="gallery-card-icon">
                <span>{getFileType(certificate)}</span>
              </div>

              <p className="gallery-category">
                {certificate.category || "Uncategorized"}
              </p>

              <h2>{certificate.title || "Untitled Certificate"}</h2>

              <p className="gallery-issuer">
                {certificate.issuer || "Issuer not specified"}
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

      {/* Certificate Preview Modal */}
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

            {getFileType(previewCertificate) === "PDF" ? (
              <iframe
                src={previewCertificate.file}
                title={previewCertificate.title}
                className="preview-frame"
              />
            ) : getFileType(previewCertificate) === "IMAGE" ? (
              <img
                src={previewCertificate.file}
                alt={previewCertificate.title}
                className="preview-image"
              />
            ) : (
              <p>
                Preview is not available for this file type.
              </p>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

export default CertificateGallery;
