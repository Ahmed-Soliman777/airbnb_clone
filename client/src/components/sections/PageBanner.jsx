const PageBanner = ({ image, mobileImage, alt, title }) => (
  <section className="mx-auto max-w-7xl px-4 pt-5" aria-label={title}>
    <div className="relative isolate aspect-[1.15/1] overflow-hidden rounded-3xl sm:aspect-[1.8/1] lg:aspect-[2.8/1]">
      <picture>
        {mobileImage && <source media="(max-width: 639px)" srcSet={mobileImage} />}
        <img
          src={image}
          alt={alt}
          className="absolute inset-0 h-full w-full object-cover"
        />
      </picture>
      <div
        className="absolute inset-0 bg-gradient-to-r from-black/65 via-black/30 to-transparent"
        aria-hidden="true"
      />
      <div className="absolute inset-0 flex items-center px-6 py-8 sm:px-10 lg:px-14">
        <h1 className="max-w-3xl text-4xl font-semibold leading-tight tracking-tight text-white sm:text-5xl lg:text-7xl">
          {title}
        </h1>
      </div>
    </div>
  </section>
);

export default PageBanner;
