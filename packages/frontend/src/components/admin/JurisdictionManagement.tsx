// FILE: packages/frontend/src/components/admin/JurisdictionManagement.tsx
// Jurisdiction management interface for tax configurations

import React, { useState, useEffect } from "react";
import {
  Plus,
  Search,
  Edit,
  Trash2,
  Globe,
  AlertCircle,
  CheckCircle,
  XCircle,
  RefreshCw,
  Flag,
  DollarSign,
  Building2,
  Info,
  Grid,
  List,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { useToast } from "../ui/toast";
import JurisdictionForm from "./JurisdictionForm";

interface Jurisdiction {
  id: string;
  code: string;
  name: string;
  description?: string;
  region?: string;
  defaultCurrency: string;
  currencySymbol?: string;
  currencyName?: string;
  currencyDecimalPlaces: number;
  taxAuthorityName?: string;
  taxAuthorityWebsite?: string;
  taxAuthorityContact?: string;
  flagEmoji?: string;
  displayOrder: number;
  isActive: boolean;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

interface Statistics {
  total: number;
  active: number;
  inactive: number;
  byRegion: { region: string; count: number }[];
}

const JurisdictionManagement: React.FC = () => {
  const { addToast } = useToast();
  const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";

  const [jurisdictions, setJurisdictions] = useState<Jurisdiction[]>([]);
  const [statistics, setStatistics] = useState<Statistics | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [regionFilter, setRegionFilter] = useState<string>("all");
  const [showForm, setShowForm] = useState(false);
  const [editingJurisdiction, setEditingJurisdiction] = useState<Jurisdiction | null>(null);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  useEffect(() => {
    loadJurisdictions();
    loadStatistics();
  }, [statusFilter, regionFilter]);

  const loadJurisdictions = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") {
        params.append("isActive", statusFilter === "active" ? "true" : "false");
      }
      if (regionFilter !== "all") {
        params.append("region", regionFilter);
      }
      if (searchTerm) {
        params.append("searchTerm", searchTerm);
      }

      const response = await fetch(`${API_URL}/api/admin/jurisdictions?${params}`);
      const data = await response.json();

      if (data.success) {
        setJurisdictions(data.jurisdictions || []);
      } else {
        addToast({
          type: "error",
          title: "Load Failed",
          description: data.error || "Failed to load jurisdictions",
        });
      }
    } catch (error) {
      addToast({
        type: "error",
        title: "Load Failed",
        description: error instanceof Error ? error.message : "Failed to load jurisdictions",
      });
    } finally {
      setLoading(false);
    }
  };

  const loadStatistics = async () => {
    try {
      const response = await fetch(`${API_URL}/api/admin/jurisdictions/statistics`);
      const data = await response.json();

      if (data.success) {
        setStatistics(data.statistics);
      }
    } catch (error) {
      console.error("Failed to load statistics:", error);
    }
  };

  const handleDelete = async (jurisdiction: Jurisdiction) => {
    if (
      !confirm(
        `Are you sure you want to deactivate jurisdiction "${jurisdiction.name}"?\n\nThis will hide it from new configurations.`
      )
    ) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/admin/jurisdictions/${jurisdiction.id}`, {
        method: "DELETE",
      });

      const data = await response.json();

      if (data.success) {
        addToast({
          type: "success",
          title: "Jurisdiction Deactivated",
          description: `${jurisdiction.name} has been deactivated`,
        });
        loadJurisdictions();
        loadStatistics();
      } else {
        addToast({
          type: "error",
          title: "Deactivation Failed",
          description: data.error || "Failed to deactivate jurisdiction",
        });
      }
    } catch (error) {
      addToast({
        type: "error",
        title: "Deactivation Failed",
        description: error instanceof Error ? error.message : "Failed to deactivate jurisdiction",
      });
    }
  };

  const handleEdit = (jurisdiction: Jurisdiction) => {
    setEditingJurisdiction(jurisdiction);
    setShowForm(true);
  };

  const handleNew = () => {
    setEditingJurisdiction(null);
    setShowForm(true);
  };

  const handleSearch = () => {
    loadJurisdictions();
  };

  const filteredJurisdictions = jurisdictions;

  const getStatusBadge = (jurisdiction: Jurisdiction) => {
    if (!jurisdiction.isActive) {
      return <Badge variant="destructive">Inactive</Badge>;
    }
    if (jurisdiction.isDefault) {
      return <Badge variant="success">Default</Badge>;
    }
    return <Badge variant="default" className="bg-blue-600">Active</Badge>;
  };

  return (
    <div className="space-y-6">
      {/* Statistics Cards */}
      {statistics && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Total Jurisdictions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-gray-900">{statistics.total}</div>
              <p className="text-xs text-gray-500 mt-1">
                {statistics.active} active, {statistics.inactive} inactive
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Active Jurisdictions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">{statistics.active}</div>
              <p className="text-xs text-gray-500 mt-1">Available for use</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">Regions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-blue-600">{statistics.byRegion.length}</div>
              <p className="text-xs text-gray-500 mt-1">
                {statistics.byRegion.slice(0, 2).map((r) => r.region).join(", ")}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Controls Bar */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 flex-1">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  type="text"
                  placeholder="Search jurisdictions..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                  className="pl-10"
                />
              </div>

              <div className="flex gap-2">
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-[120px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={regionFilter} onValueChange={setRegionFilter}>
                  <SelectTrigger className="w-[150px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Regions</SelectItem>
                    {statistics?.byRegion.map((r) => (
                      <SelectItem key={r.region} value={r.region}>
                        {r.region} ({r.count})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex gap-2">
              {/* View Mode Toggle */}
              <div className="flex border rounded-md">
                <Button
                  variant={viewMode === "grid" ? "default" : "ghost"}
                  size="sm"
                  onClick={() => setViewMode("grid")}
                  className="rounded-r-none"
                >
                  <Grid className="h-4 w-4" />
                </Button>
                <Button
                  variant={viewMode === "list" ? "default" : "ghost"}
                  size="sm"
                  onClick={() => setViewMode("list")}
                  className="rounded-l-none"
                >
                  <List className="h-4 w-4" />
                </Button>
              </div>

              <Button variant="outline" onClick={loadJurisdictions} disabled={loading}>
                <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </Button>
              <Button onClick={handleNew}>
                <Plus className="h-4 w-4 mr-2" />
                New Jurisdiction
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Loading State */}
      {loading && jurisdictions.length === 0 && (
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-center py-12">
              <RefreshCw className="h-8 w-8 text-blue-600 animate-spin" />
              <span className="ml-3 text-gray-600">Loading jurisdictions...</span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Empty State */}
      {!loading && filteredJurisdictions.length === 0 && (
        <Card>
          <CardContent className="pt-6">
            <div className="text-center py-12">
              <Globe className="h-16 w-16 text-gray-300 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                {searchTerm ? "No matching jurisdictions found" : "No jurisdictions"}
              </h3>
              <p className="text-sm text-gray-600 mb-6">
                {searchTerm
                  ? "Try adjusting your search or filters"
                  : "Get started by creating your first jurisdiction"}
              </p>
              {!searchTerm && (
                <Button onClick={handleNew}>
                  <Plus className="h-4 w-4 mr-2" />
                  Create First Jurisdiction
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Jurisdictions Grid View */}
      {!loading && filteredJurisdictions.length > 0 && viewMode === "grid" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredJurisdictions.map((jurisdiction) => (
            <Card key={jurisdiction.id} className="hover:shadow-md transition-shadow">
              <CardContent className="pt-6">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="text-4xl">{jurisdiction.flagEmoji || "🌍"}</div>
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-semibold text-gray-900">{jurisdiction.name}</h3>
                        {getStatusBadge(jurisdiction)}
                      </div>
                      <p className="text-sm text-gray-600">{jurisdiction.code}</p>
                    </div>
                  </div>
                </div>

                {jurisdiction.description && (
                  <p className="text-sm text-gray-600 mb-4">{jurisdiction.description}</p>
                )}

                <div className="space-y-2 mb-4">
                  {jurisdiction.region && (
                    <div className="flex items-center gap-2 text-sm">
                      <Globe className="h-4 w-4 text-gray-400" />
                      <span className="text-gray-700">{jurisdiction.region}</span>
                    </div>
                  )}

                  <div className="flex items-center gap-2 text-sm">
                    <DollarSign className="h-4 w-4 text-gray-400" />
                    <span className="text-gray-700">
                      {jurisdiction.currencySymbol || jurisdiction.defaultCurrency}
                      {jurisdiction.currencyName && ` (${jurisdiction.currencyName})`}
                    </span>
                  </div>

                  {jurisdiction.taxAuthorityName && (
                    <div className="flex items-center gap-2 text-sm">
                      <Building2 className="h-4 w-4 text-gray-400" />
                      <span className="text-gray-700">{jurisdiction.taxAuthorityName}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-4 border-t">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleEdit(jurisdiction)}
                  >
                    <Edit className="h-4 w-4 mr-1" />
                    Edit
                  </Button>
                  {jurisdiction.isActive && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDelete(jurisdiction)}
                      className="text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4 mr-1" />
                      Deactivate
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Jurisdictions List View */}
      {!loading && filteredJurisdictions.length > 0 && viewMode === "list" && (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Jurisdiction
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Region
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Currency
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Tax Authority
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredJurisdictions.map((jurisdiction) => (
                    <tr key={jurisdiction.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="text-2xl">{jurisdiction.flagEmoji || "🌍"}</div>
                          <div>
                            <div className="text-sm font-medium text-gray-900">{jurisdiction.name}</div>
                            <div className="text-sm text-gray-500">{jurisdiction.code}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">{jurisdiction.region || "-"}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">
                          {jurisdiction.currencySymbol || jurisdiction.defaultCurrency}
                        </div>
                        <div className="text-sm text-gray-500">{jurisdiction.currencyName}</div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-gray-900 max-w-xs truncate">
                          {jurisdiction.taxAuthorityName || "-"}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {getStatusBadge(jurisdiction)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleEdit(jurisdiction)}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          {jurisdiction.isActive && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDelete(jurisdiction)}
                              className="text-red-600 hover:text-red-700"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Form Modal */}
      {showForm && (
        <JurisdictionForm
          jurisdiction={editingJurisdiction}
          onClose={() => {
            setShowForm(false);
            setEditingJurisdiction(null);
          }}
          onSuccess={() => {
            setShowForm(false);
            setEditingJurisdiction(null);
            loadJurisdictions();
            loadStatistics();
          }}
        />
      )}
    </div>
  );
};

export default JurisdictionManagement;
