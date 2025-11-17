// FILE: packages/frontend/src/components/gl/journal-entries/components/AccountSelector.tsx
// Searchable account selector with keyboard navigation

import React, { useState, useEffect, useRef } from "react";
import { Account } from "../types";

interface AccountSelectorProps {
  accounts: Account[];
  value: string;
  onChange: (accountId: string) => void;
  placeholder?: string;
}

export const AccountSelector: React.FC<AccountSelectorProps> = ({
  accounts,
  value,
  onChange,
  placeholder = "Search account...",
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [dropdownPosition, setDropdownPosition] = useState({
    top: 0,
    left: 0,
    width: 0,
  });
  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Filter accounts based on search term
  const filteredAccounts = accounts.filter((account) => {
    const searchLower = searchTerm.toLowerCase();
    return (
      account.accountCode.toLowerCase().includes(searchLower) ||
      account.accountName.toLowerCase().includes(searchLower)
    );
  });

  // Get selected account display text
  const selectedAccount = accounts.find((a) => a.id === value);
  const displayText = selectedAccount
    ? `${selectedAccount.accountCode} - ${selectedAccount.accountName}`
    : "";

  // Calculate dropdown position
  const updateDropdownPosition = () => {
    if (inputRef.current) {
      const rect = inputRef.current.getBoundingClientRect();
      setDropdownPosition({
        top: rect.bottom,
        left: rect.left,
        width: rect.width,
      });
    }
  };

  // Scroll highlighted item into view
  const scrollToHighlighted = (index: number) => {
    const option = optionRefs.current[index];
    if (option && dropdownRef.current) {
      const dropdown = dropdownRef.current;
      const optionTop = option.offsetTop;
      const optionBottom = optionTop + option.offsetHeight;
      const dropdownTop = dropdown.scrollTop;
      const dropdownBottom = dropdownTop + dropdown.clientHeight;

      if (optionBottom > dropdownBottom) {
        // Scroll down to show the option
        dropdown.scrollTop = optionBottom - dropdown.clientHeight;
      } else if (optionTop < dropdownTop) {
        // Scroll up to show the option
        dropdown.scrollTop = optionTop;
      }
    }
  };

  // Handle keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === "Enter" || e.key === "ArrowDown") {
        setIsOpen(true);
        updateDropdownPosition();
        e.preventDefault();
      }
      return;
    }

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setHighlightedIndex((prev) => {
          const newIndex =
            prev < filteredAccounts.length - 1 ? prev + 1 : prev;
          scrollToHighlighted(newIndex);
          return newIndex;
        });
        break;
      case "ArrowUp":
        e.preventDefault();
        setHighlightedIndex((prev) => {
          const newIndex = prev > 0 ? prev - 1 : 0;
          scrollToHighlighted(newIndex);
          return newIndex;
        });
        break;
      case "Enter":
        e.preventDefault();
        if (filteredAccounts[highlightedIndex]) {
          onChange(filteredAccounts[highlightedIndex].id);
          setIsOpen(false);
          setSearchTerm("");
        }
        break;
      case "Escape":
        setIsOpen(false);
        setSearchTerm("");
        break;
    }
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setSearchTerm("");
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Update position on scroll and resize
  useEffect(() => {
    if (isOpen) {
      const handleScroll = () => {
        updateDropdownPosition();
      };

      window.addEventListener("scroll", handleScroll, true);
      window.addEventListener("resize", handleScroll);

      return () => {
        window.removeEventListener("scroll", handleScroll, true);
        window.removeEventListener("resize", handleScroll);
      };
    }
  }, [isOpen]);

  // Reset highlighted index when filtered accounts change
  useEffect(() => {
    setHighlightedIndex(0);
  }, [searchTerm]);

  return (
    <div ref={containerRef} className="relative w-full">
      <input
        ref={inputRef}
        type="text"
        value={isOpen ? searchTerm : displayText}
        onChange={(e) => {
          setSearchTerm(e.target.value);
          setIsOpen(true);
          updateDropdownPosition();
        }}
        onFocus={() => {
          setIsOpen(true);
          updateDropdownPosition();
        }}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className="w-full px-2 py-1 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      />

      {isOpen && (
        <div
          ref={dropdownRef}
          className="fixed z-[9999] bg-white border border-gray-300 rounded-lg shadow-lg max-h-60 overflow-y-auto min-w-[300px]"
          style={{
            top: `${dropdownPosition.top}px`,
            left: `${dropdownPosition.left}px`,
            width: `${dropdownPosition.width || 300}px`,
          }}
        >
          {filteredAccounts.length === 0 ? (
            <div className="px-3 py-2 text-sm text-gray-500">
              No accounts found
            </div>
          ) : (
            filteredAccounts.map((account, index) => (
              <div
                key={account.id}
                ref={(el) => (optionRefs.current[index] = el)}
                onClick={() => {
                  onChange(account.id);
                  setIsOpen(false);
                  setSearchTerm("");
                }}
                onMouseEnter={() => setHighlightedIndex(index)}
                className={`px-3 py-2 cursor-pointer text-sm ${
                  index === highlightedIndex
                    ? "bg-blue-100 text-blue-900"
                    : "hover:bg-gray-100"
                } ${value === account.id ? "font-semibold bg-blue-50" : ""}`}
              >
                <div className="font-medium text-gray-900">
                  {account.accountCode}
                </div>
                <div className="text-xs text-gray-600">{account.accountName}</div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
