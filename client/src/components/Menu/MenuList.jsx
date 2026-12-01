import { MenuIcon, UserRound } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { logout } from "@/store/Slices/authslice";
import { apiUrl } from "@/utils/api";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function MenuList({ variant = "default" }) {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  const { isAuthenticated, user } = useSelector((state) => state.auth);
  const unreadCount = useSelector((state) => state.messages.unreadCount);
  const fullName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    user?.name ||
    t("navbar.menu.account");
  const initials = fullName
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    setLogoutError("");
    try {
      const response = await fetch(apiUrl("logout"), {
        method: "POST",
        credentials: "include",
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || t("navbar.menu.logoutFailed"));
      }
      dispatch(logout());
      navigate("/");
    } catch (error) {
      setLogoutError(error.message || t("navbar.menu.logoutFailed"));
    } finally {
      setIsLoggingOut(false);
    }
  };

  const menuItemClassName =
    "min-h-13 rounded-none px-5 py-3 text-base font-normal text-[#333] focus:bg-gray-100";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {variant === "bottom" ? (
          <Button
            variant="ghost"
            aria-label={
              isAuthenticated
                ? t("navbar.menu.openAccountMenu")
                : t("navbar.menu.openMenu")
            }
            className="h-auto flex-col gap-1 rounded-none px-2 py-0 text-gray-600 hover:bg-transparent hover:text-black"
          >
            <MenuIcon size={24} strokeWidth={1} />
            <span className="text-xs font-medium">{t("navbar.menu.menu")}</span>
          </Button>
        ) : (
          <Button
            variant="outline"
            aria-label={
              isAuthenticated
                ? t("navbar.menu.openAccountMenu")
                : t("navbar.menu.openMenu")
            }
            className="h-[50px] min-w-[90px] justify-between gap-3 rounded-full border-[#ddd] bg-white px-1.5 pl-5 shadow-none hover:bg-white hover:shadow-sm"
          >
            <MenuIcon  className="text-[#ff385c]" />
            <span
              aria-hidden="true"
              className={`flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white bg-[#ff385c]`}
            >
              {isAuthenticated ? (
                initials
              ) : (
                <UserRound  />
              )}
            </span>
          </Button>
        )}
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-[286px] rounded-2xl border-gray-200 bg-white p-0 text-[#333] shadow-lg"
      >
        {isAuthenticated ? (
          <>
            <DropdownMenuLabel className="px-5 pb-3 pt-4 font-normal">
              <span className="block truncate text-base font-semibold text-[#222]">
                {fullName}
              </span>
              <span className="mt-1 block truncate text-sm font-normal text-gray-500">
                {user?.email}
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="mx-0 my-0 h-px" />
            <DropdownMenuGroup>
              <DropdownMenuItem asChild className={menuItemClassName}>
                <Link to="/reservations">{t("navbar.menu.trips")}</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild className={menuItemClassName}>
                <Link to="/wishlists">{t("navbar.menu.wishlists")}</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild className={menuItemClassName}>
                <Link to="/profile">{t("navbar.menu.account")}</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild className={menuItemClassName}>
                <Link to="/ai-recommendation">AI Recommendations</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild className={menuItemClassName}>
                <Link to="/help">{t("navbar.menu.helpCenter")}</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild className={menuItemClassName}>
                <Link
                  to="/messages"
                  className="flex w-full items-center justify-between"
                >
                  <span>Messages</span>
                  {unreadCount > 0 && (
                    <span
                      aria-label={`${unreadCount} unread messages`}
                      className="ml-3 inline-flex min-w-5 items-center justify-center rounded-full bg-[#ff385c] px-1.5 py-0.5 text-xs font-semibold text-white"
                    >
                      {unreadCount}
                    </span>
                  )}
                </Link>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator className="mx-0 my-0 h-px" />
            <DropdownMenuItem
              onSelect={(event) => {
                event.preventDefault();
                handleLogout();
              }}
              disabled={isLoggingOut}
              className={menuItemClassName}
            >
              {isLoggingOut
                ? t("navbar.menu.loggingOut")
                : t("navbar.menu.logOut")}
            </DropdownMenuItem>
            {logoutError && (
              <p className="px-5 py-2 text-sm text-red-600" role="alert">
                {logoutError}
              </p>
            )}
          </>
        ) : (
          <>
            <DropdownMenuGroup>
              <DropdownMenuItem
                asChild
                className="min-h-13 rounded-none px-5 py-3 text-base font-semibold text-[#333] focus:bg-gray-100"
              >
                <Link to="/signup">{t("navbar.menu.signUp")}</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild className={menuItemClassName}>
                <Link to="/login">{t("navbar.menu.logIn")}</Link>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator className="mx-0 my-0 h-px" />
            <DropdownMenuGroup>
              <DropdownMenuItem asChild className={menuItemClassName}>
                <Link to="/ai-recommendation">AI Recommendations</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild className={menuItemClassName}>
                <Link to="/help">{t("navbar.menu.helpCenter")}</Link>
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
