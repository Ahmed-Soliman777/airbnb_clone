import {
  CircleUserRound,
  Compass,
  Globe,
  LogIn,
  MessageCircleMore,
  SearchIcon,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSelector } from "react-redux";
import { Link, NavLink, useLocation } from "react-router-dom";

import Logo from "../../assets/Airbnb-Logo.wine.svg";
import ExperiencesIcon from "../../assets/experience_icon.avif";
import HomesIcon from "../../assets/home_icon.avif";
import ServicesIcon from "../../assets/service_icon.avif";
import SearchBar from "../SearchBar/SearchBar";

import MenuList from "../Menu/MenuList";
import "./Navbar.css";

export default function Navbar({ toggleTranslateModal }) {
  const { t } = useTranslation();
  const direction = useSelector((state) => state.lang.direction);
  const isLoggedIn = useSelector((state) => state.auth.isAuthenticated);

  const location = useLocation();
  const [showMobileSearch, setShowMobileSearch] = useState(false);
  const [mobileSearchType, setMobileSearchType] = useState("home");

  const isServicePage =
    ["/homes", "/experiences", "/services"].includes(location.pathname) ||
    location.pathname.startsWith("/experiences/search") ||
    location.pathname.startsWith("/services/search");

  const getSearchTypeFromPath = () => {
    if (location.pathname.startsWith("/experiences")) return "experience";
    if (location.pathname.startsWith("/services")) return "service";
    return "home";
  };

  const openMobileSearch = () => {
    setMobileSearchType(getSearchTypeFromPath());
    setShowMobileSearch(true);
  };


  const getUnderlinePosition = () => {
    const path = location.pathname;

    const isHomes = path.startsWith("/homes");
    const isExperiences = path.startsWith("/experiences");
    const isServices = path.startsWith("/services");

    if (direction === "rtl") {
      if (isHomes) return "right-0";
      if (isExperiences) return "right-1/3";
      if (isServices) return "right-2/3";
      return "right-0";
    } else {
      if (isHomes) return "left-0";
      if (isExperiences) return "left-1/3";
      if (isServices) return "left-2/3";
      return "left-0";
    }
  };


  return (
    <>
      <nav
        className="bg-white px-4 sm:px-6 md:px-8 lg:px-12  z-40
            transition-all duration-500 ease-in-out pt-5"
      >
        {/* Mobile Search Bar - Click to open full screen */}
        {isServicePage && (
          <div className="md:hidden mb-3">
            <button
              type="button"
              onClick={openMobileSearch}
              className="flex w-full items-center justify-center gap-3 rounded-full border border-gray-200 bg-white px-4 py-4 shadow-[0_6px_20px_rgba(0,0,0,0.12)] transition-shadow hover:shadow-lg"
            >
              <SearchIcon size={20} className="text-gray-600" />
              <span className="font-medium text-gray-900">
                {t("navbar.startSearch")}
              </span>
            </button>
          </div>
        )}

        {/* header */}
        <div
          className="flex flex-wrap md:flex-nowrap justify-between items-center gap-4
                transition-all duration-500 ease-in-out"
        >
          {/* Logo */}
          <Link
            to={"/homes"}
            className='
                        hidden md:order-1 md:flex w-20 sm:w-24 md:w-28 lg:w-30 shrink-0
                        transition-all duration-500 ease-in-out
                    '
          >
            <img src={Logo} alt="airbnb_logo" className="w-full" />
          </Link>

          {/* Navbar links */}
          {isServicePage && (
            <div
              className="order-1 relative mx-0 mt-2 flex w-full justify-around transition-all duration-500 ease-in-out md:order-2 md:ms-4 md:mt-3 md:mx-2 md:w-auto md:flex-1 md:max-w-2xl lg:ms-8 xl:ms-12"

            >
              {/* Animated underline - hidden on small screens */}
              <div
                className={`
                            absolute bottom-0 hidden h-0.5 bg-black w-1/3 md:block
                            transition-all duration-300 ease-in-out 
                            ${getUnderlinePosition()}
                        `}
              ></div>

              {/* Homes */}
              <NavLink
                to="/homes"
                className={({ isActive }) => `
                                flex items-center gap-1 
                                ${isActive
                    ? "text-black font-semibold"
                    : "text-(--color-dark-gray)"
                  } 
                                hover:scale-105 hover:text-black 
                                transition-all duration-300 ease-in-out
                            `}
              >
                <div
                  className="hidden w-7 md:block md:w-16 lg:w-18 transition-all duration-300"
                >
                  <img src={HomesIcon} alt="homes_icon" className="w-full" />
                </div>
                <span
                  className="relative text-sm lg:text-base transition-all duration-300"
                >
                  {t("navbar.homes")}
                </span>
              </NavLink>

              {/* Experiences */}
              <NavLink
                to="/experiences"
                className={({ isActive }) => `
                                flex items-center gap-1 
                                ${isActive
                    ? "text-black font-semibold"
                    : "text-(--color-dark-gray)"
                  } 
                                hover:scale-105 hover:text-black 
                                transition-all duration-300 ease-in-out
                            `}
              >
                <div
                  className="relative hidden text-[10px] font-bold start-16 md:start-20 lg:start-22 -top-5 new_tag_style text-white transition-all duration-300 md:block"
                >
                  {t("navbar.new")}
                </div>
                <div
                  className="hidden w-7 md:block md:w-16 lg:w-18 transition-all duration-300"
                >
                  <img
                    src={ExperiencesIcon}
                    alt="experiences_icon"
                    className="w-full"
                  />
                </div>
                <span
                  className="relative text-sm lg:text-base transition-all duration-300"
                >
                  {t("navbar.experiences")}
                </span>
              </NavLink>

              {/* Services */}
              <NavLink
                to="/services"
                className={({ isActive }) => `
                                flex items-center gap-1 
                                ${isActive
                    ? "text-black font-semibold"
                    : "text-(--color-dark-gray)"
                  } 
                                hover:scale-105 hover:text-black 
                                transition-all duration-300 ease-in-out
                            `}
              >
                <div
                  className="relative hidden text-[10px] font-bold start-16 md:start-20 lg:start-22 -top-5 new_tag_style text-white transition-all duration-300 md:block"

                >
                  {t("navbar.new")}
                </div>
                <div
                  className="hidden w-7 md:block md:w-16 lg:w-18 transition-all duration-300"
                >
                  <img
                    src={ServicesIcon}
                    alt="services_icon"
                    className="w-full"
                  />
                </div>
                <span
                  className="relative text-sm lg:text-base transition-all duration-300 "
                >
                  {t("navbar.services")}
                </span>
              </NavLink>
            </div>
          )}

          {/* Action buttons with slide animation */}
          <div
            className="
                    order-2 flex items-center justify-end gap-2 sm:gap-3 md:order-3 md:gap-4 lg:gap-5
                    transition-all duration-500 ease-in-out
                    "
          >
            <span
              className="
                        hidden lg:inline-block cursor_pointer font-semibold
                        rounded-lg py-1 px-2 cursor-pointer text-sm lg:text-base
                        transition-all duration-300 ease-in-out
                        "
            >
              {location.pathname.startsWith("/host") ? (
                <Link to="/homes">Switch to traveling</Link>
              ) : (
                <Link to="/host">{t("navbar.host")}</Link>
              )}
            </span>

            <span
              className="hidden md:flex cursor_pointer p-1.5 sm:p-2 cursor-pointer
                            hover:scale-110
                            transition-all duration-300 ease-in-out"
              onClick={toggleTranslateModal}
            >
              <Globe size={18} className="sm:w-5 sm:h-5" />
            </span>

            <div className="hidden md:block">
              <MenuList />
            </div>
          </div>
        </div>

        {/* Search bar - Hidden on mobile */}
        {isServicePage && (
          <div
            className="
                    hidden lg:block mt-2 sm:mt-3 md:mt-4 
                    transition-all duration-500 ease-in-out
                    "
          >
            <SearchBar />
          </div>
        )}
      </nav>

      {/* Mobile Bottom Navigation */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 shadow-lg z-50">
        <div className="flex justify-around items-center py-3 px-4">
          {/* Explore */}
          <NavLink
            to="/homes"
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 transition-colors ${isActive ? "text-[#FF385C]" : "text-gray-600 hover:text-black"
              }`
            }
          >
            <Compass strokeWidth={1} />
            <span className="text-xs font-medium">Explore</span>
          </NavLink>

          {/* Menu */}
          <div className="flex flex-col items-center">
            <MenuList variant="bottom" />
          </div>

          {/* if logged in show trips and messages */}
          {isLoggedIn && (
            <>
              {/* Trips */}
              <NavLink
                to="/reservations"
                className={({ isActive }) =>
                  `flex flex-col items-center gap-1 transition-colors ${isActive
                    ? "text-[#FF385C]"
                    : "text-gray-600 hover:text-black"
                  }`
                }
              >
                <Globe strokeWidth={1} />
                <span className="text-xs font-medium">Trips</span>
              </NavLink>
              {/* Messages */}
              <NavLink
                to="/messages"
                className={({ isActive }) =>
                  `flex flex-col items-center gap-1 transition-colors ${isActive
                    ? "text-[#FF385C]"
                    : "text-gray-600 hover:text-black"
                  }`
                }
              >
                <MessageCircleMore strokeWidth={1} />{" "}
                <span className="text-xs font-medium">Messages</span>
              </NavLink>
            </>
          )}

          {/* Login */}
          {isLoggedIn ? (
            <NavLink
              to="/profile"
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 transition-colors ${isActive ? "text-[#FF385C]" : "text-gray-600 hover:text-black"
                }`
              }
            >
              <CircleUserRound strokeWidth={1} />
              <span className="text-xs font-medium">Profile</span>
            </NavLink>
          ) : (
            <NavLink
              to="/login"
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 transition-colors ${isActive ? "text-[#FF385C]" : "text-gray-600 hover:text-black"
                }`
              }
            >
              <LogIn size={24} />
              <span className="text-xs font-medium">Login</span>
            </NavLink>
          )}
        </div>
      </div>

      {/* Full Screen Mobile Search Modal */}
      {showMobileSearch && (
        <div className="fixed inset-0 z-100 bg-white md:hidden">
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
              <div role="tablist" aria-label={t("mobileSearch.categories")} className="flex flex-1 items-center justify-around">
                {[
                  { type: "home", label: t("navbar.homes")},
                  { type: "experience", label: t("navbar.experiences") },
                  { type: "service", label: t("navbar.services") },
                ].map((category) => (
                  <button
                    key={category.type}
                    type="button"
                    role="tab"
                    onClick={() => setMobileSearchType(category.type)}
                    className={`flex min-w-0 flex-col items-center gap-1 px-2 pb-2 text-sm transition-colors `}
                  >
                    <span>{category.label}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setShowMobileSearch(false)}
                aria-label={t("mobileSearch.close")}
                className="ml-3 flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-gray-200 shadow-md transition hover:shadow-lg"
              >
                <span aria-hidden="true" className="text-3xl font-light leading-none">×</span>
              </button>
            </div>
            <SearchBar
              variant="mobile"
              searchTypeOverride={mobileSearchType}
              onSearchComplete={() => setShowMobileSearch(false)}
            />
          </div>
        </div>
      )}
    </>
  );
}
