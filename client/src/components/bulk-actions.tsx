import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { 
  Bell, Check, X, Mail, Users, 
  ChevronDown, ChevronUp, Trash2 
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Member } from "@shared/schema";

interface BulkActionsProps {
  members: Member[];
  onSendReminders: (memberIds: string[]) => void;
  onMarkPaid?: (memberIds: string[]) => void;
  isLoading?: boolean;
}

export function BulkActions({ 
  members = [], 
  onSendReminders,
  onMarkPaid,
  isLoading = false
}: BulkActionsProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isExpanded, setIsExpanded] = useState(false);

  const unpaidMembers = (members || []).filter(m => m.paymentStatus !== "paid");
  const selectedCount = selectedIds.size;
  const allSelected = selectedCount === unpaidMembers.length && unpaidMembers.length > 0;
  const someSelected = selectedCount > 0 && selectedCount < unpaidMembers.length;

  const toggleMember = (id: string) => {
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    setSelectedIds(newSet);
  };

  const toggleAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(unpaidMembers.map(m => m.id)));
    }
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleSendReminders = () => {
    onSendReminders(Array.from(selectedIds));
    clearSelection();
  };

  const handleMarkPaid = () => {
    if (onMarkPaid) {
      onMarkPaid(Array.from(selectedIds));
      clearSelection();
    }
  };

  if (unpaidMembers.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3" data-testid="bulk-actions-container">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Checkbox
            checked={allSelected}
            onCheckedChange={toggleAll}
            className="data-[state=indeterminate]:bg-primary"
            data-state={someSelected ? "indeterminate" : allSelected ? "checked" : "unchecked"}
            data-testid="checkbox-select-all"
          />
          <span className="text-sm text-muted-foreground">
            {selectedCount > 0 
              ? `${selectedCount} of ${unpaidMembers.length} selected`
              : `${unpaidMembers.length} unpaid members`
            }
          </span>
        </div>
        
        <div className="flex items-center gap-2">
          <AnimatePresence>
            {selectedCount > 0 && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="flex items-center gap-2"
              >
                <Button
                  size="sm"
                  onClick={handleSendReminders}
                  disabled={isLoading}
                  data-testid="button-bulk-remind"
                >
                  <Bell className="w-4 h-4 mr-1" />
                  Remind ({selectedCount})
                </Button>
                
                {onMarkPaid && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="sm" variant="outline" data-testid="button-bulk-more">
                        More
                        <ChevronDown className="w-4 h-4 ml-1" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={handleMarkPaid}>
                        <Check className="w-4 h-4 mr-2" />
                        Mark as Paid
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={clearSelection}>
                        <X className="w-4 h-4 mr-2" />
                        Clear Selection
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
                
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={clearSelection}
                  data-testid="button-clear-selection"
                >
                  <X className="w-4 h-4" />
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
          
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setIsExpanded(!isExpanded)}
            data-testid="button-toggle-list"
          >
            {isExpanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </Button>
        </div>
      </div>
      
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="space-y-2 max-h-64 overflow-y-auto border rounded-md p-2">
              {unpaidMembers.map((member, index) => (
                <motion.div
                  key={member.id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.03 }}
                  className={`flex items-center gap-3 p-2 rounded-md hover-elevate cursor-pointer ${
                    selectedIds.has(member.id) ? 'bg-primary/10' : ''
                  }`}
                  onClick={() => toggleMember(member.id)}
                  data-testid={`member-row-${member.id}`}
                >
                  <Checkbox
                    checked={selectedIds.has(member.id)}
                    onCheckedChange={() => toggleMember(member.id)}
                    onClick={(e) => e.stopPropagation()}
                  />
                  <Avatar className="w-8 h-8">
                    <AvatarImage src={member.avatarUrl || undefined} />
                    <AvatarFallback className="text-xs">
                      {member.displayName.substring(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{member.displayName}</p>
                    {member.email && (
                      <p className="text-xs text-muted-foreground truncate">{member.email}</p>
                    )}
                  </div>
                  <Badge variant="outline" className="text-xs">
                    {member.paymentStatus === "pending" ? "Pending" : member.paymentStatus}
                  </Badge>
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
