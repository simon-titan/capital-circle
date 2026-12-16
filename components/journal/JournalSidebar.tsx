"use client";

import { Box, Button, Divider, HStack, Icon, Menu, MenuButton, MenuItem, MenuList, Stack, Text } from "@chakra-ui/react";
import { ArrowLeft, BarChart3, Calculator, CalendarDays, ChevronDown, Home, ListOrdered, NotebookText, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useJournal } from "./JournalProvider";
import { ARCHIV } from "./pfade";

const NAV_ITEMS = [
  { href: ARCHIV, label: "Übersicht", short: "Übersicht", icon: Home },
  { href: `${ARCHIV}/dashboard`, label: "Dashboard", short: "Dashboard", icon: BarChart3 },
  { href: `${ARCHIV}/trades`, label: "Trades", short: "Trades", icon: ListOrdered },
  { href: `${ARCHIV}/tage`, label: "Tages Ansicht", short: "Tage", icon: CalendarDays },
] as const;

/** Nur wer Einträge im klassischen Journal (vor 09/2026) hat, sieht den Punkt. */
const KLASSISCH = { href: `${ARCHIV}/klassisch`, label: "Klassisches Journal", short: "Klassisch", icon: NotebookText } as const;

/** Die Detailansicht eines Trades gehört zu „Trades“ — sonst wäre dort kein Eintrag aktiv. */
function istAktiv(pathname: string, href: string): boolean {
  if (pathname === href) return true;
  return href === `${ARCHIV}/trades` && pathname.startsWith(`${ARCHIV}/trades/`);
}

/** Aktiver Eintrag wie in der Plattform-Sidebar: Gold-Wash, Gold-Kante, leichter Glow. */
function navItemProps(active: boolean) {
  return {
    bg: active ? "linear-gradient(90deg, rgba(212, 176, 128, 0.16) 0%, rgba(212, 176, 128, 0.03) 100%)" : "transparent",
    borderWidth: "1px",
    borderColor: active ? "var(--cc-gold-line)" : "transparent",
    color: active ? "var(--cc-gold-light)" : "var(--cc-text-2)",
    boxShadow: active ? "0 0 18px rgba(212, 176, 128, 0.1)" : "none",
    _hover: active ? {} : { bg: "rgba(255, 255, 255, 0.04)", color: "var(--cc-text)" },
    borderRadius: "8px",
    fontWeight: 500,
  };
}

export function JournalSidebar({ hatKlassisch }: { hatKlassisch: boolean }) {
  const pathname = usePathname();
  const { accounts, activeAccount, setActiveAccountId } = useJournal();
  const navItems: ReadonlyArray<{ href: string; label: string; short: string; icon: typeof Home }> = hatKlassisch
    ? [...NAV_ITEMS, KLASSISCH]
    : NAV_ITEMS;

  /*
   * Der Umschalter erscheint erst ab dem zweiten Konto. Beim ersten Betreten legt
   * der Provider automatisch eines an — ein Dropdown mit einem einzigen Eintrag,
   * dessen Namen der Nutzer nie gewählt hat, erklärt sich niemandem. Trades hängen
   * weiterhin an `account_id`; sobald es eine Oberfläche zum Anlegen weiterer
   * Konten gibt (Prop-Firm vs. Live), kommt der Umschalter von selbst zurück.
   */
  const accountSwitcher = accounts.length > 1 && (
    <Menu placement="bottom-start" isLazy>
      <MenuButton
        as={Button}
        size="sm"
        w={{ base: "auto", lg: "100%" }}
        variant="line"
        leftIcon={<Wallet size={15} />}
        rightIcon={<ChevronDown size={13} />}
        justifyContent="flex-start"
        textAlign="left"
        flexShrink={0}
      >
        <Box as="span" display="block" isTruncated maxW={{ base: "120px", lg: "none" }}>
          {activeAccount?.name ?? "Konto"}
        </Box>
      </MenuButton>
      <MenuList bg="var(--cc-panel-solid)" borderColor="var(--cc-gold-line)" minW="220px" py={1}>
        {accounts.map((account) => (
          <MenuItem
            key={account.id}
            onClick={() => setActiveAccountId(account.id)}
            bg={account.id === activeAccount?.id ? "var(--j-accent-soft)" : "transparent"}
            color={account.id === activeAccount?.id ? "var(--cc-gold-light)" : "var(--cc-text)"}
            _hover={{ bg: "var(--j-accent-soft)" }}
            fontSize="sm"
          >
            {account.name}
          </MenuItem>
        ))}
      </MenuList>
    </Menu>
  );

  /* Zurück zum neuen Journal (DAD) — ersetzt seit 16.12.2026 „Trade hinzufügen“. */
  const zurueckButton = (
    <Button
      as={Link}
      href="/trading-journal"
      size="sm"
      variant="line"
      // Ohne Umschalter steht der Button auf Mobil allein in der Zeile.
      w={{ base: accountSwitcher ? "auto" : "100%", lg: "100%" }}
      leftIcon={<ArrowLeft size={15} />}
      flexShrink={0}
    >
      Trading Journal
    </Button>
  );

  return (
    <>
      {/* Mobil: Konto + CTA in einer Zeile, darunter eine scrollbare Tableiste. */}
      <Stack display={{ base: "flex", lg: "none" }} gap={3} w="100%">
        <HStack gap={2} justify="space-between">
          {accountSwitcher}
          {zurueckButton}
        </HStack>

        <HStack
          as="nav"
          aria-label="Trading Journal"
          gap={1}
          overflowX="auto"
          pb={1}
          mx={-1}
          px={1}
          sx={{
            scrollbarWidth: "none",
            "&::-webkit-scrollbar": { display: "none" },
          }}
        >
          {navItems.map((item) => {
            const active = istAktiv(pathname, item.href);
            return (
              <Button
                key={item.href}
                as={Link}
                href={item.href}
                size="sm"
                variant="ghost"
                leftIcon={<Icon as={item.icon} boxSize={3.5} />}
                {...navItemProps(active)}
                borderColor={active ? "var(--cc-gold-line)" : "var(--j-line)"}
                fontSize="xs"
                flexShrink={0}
                aria-current={active ? "page" : undefined}
              >
                {item.short}
              </Button>
            );
          })}
          <Button
            as={Link}
            href="/position-rechner"
            size="sm"
            variant="ghost"
            leftIcon={<Calculator size={14} />}
            {...navItemProps(false)}
            borderColor="var(--j-line)"
            fontSize="xs"
            flexShrink={0}
          >
            Rechner
          </Button>
        </HStack>
      </Stack>

      {/* Ab lg: linke Spalte als Glas-Karte, klebt beim Scrollen. */}
      <Stack
        as="nav"
        aria-label="Trading Journal"
        display={{ base: "none", lg: "flex" }}
        className="cc-card cc-card--still"
        gap={1.5}
        w="228px"
        p={3}
        flexShrink={0}
        position="sticky"
        top="calc(var(--cc-strip-h) + 24px)"
        alignSelf="flex-start"
      >
        {accountSwitcher}
        {zurueckButton}

        <Text
          fontSize="11px"
          letterSpacing="0.12em"
          textTransform="uppercase"
          color="var(--cc-text-2)"
          fontWeight={500}
          pt={4}
          pb={1}
          px={2}
        >
          Altes Journal · nur lesen
        </Text>

        {navItems.map((item) => {
          const active = istAktiv(pathname, item.href);
          return (
            <Button
              key={item.href}
              as={Link}
              href={item.href}
              size="sm"
              h="38px"
              variant="ghost"
              justifyContent="flex-start"
              leftIcon={<Icon as={item.icon} boxSize={4} />}
              {...navItemProps(active)}
              aria-current={active ? "page" : undefined}
            >
              {item.label}
            </Button>
          );
        })}

        <Divider borderColor="var(--j-line)" my={2} />

        <Button
          as={Link}
          href="/position-rechner"
          size="sm"
          h="38px"
          variant="ghost"
          justifyContent="flex-start"
          leftIcon={<Calculator size={16} />}
          {...navItemProps(false)}
        >
          Positionsrechner
        </Button>
      </Stack>
    </>
  );
}
