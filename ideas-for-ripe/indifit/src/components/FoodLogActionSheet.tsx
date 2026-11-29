import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { Colors, Spacing, Radius, Typography } from '../constants/theme';
import { FoodLog } from '../types';

export interface FoodLogActionSheetProps {
  visible: boolean;
  log?: FoodLog | null;
  mode?: string;
  onClose: () => void;
  onDelete?: (log: FoodLog) => void;
  onEdit?: (log: FoodLog) => void;
}

export const FoodLogActionSheet = React.memo(function FoodLogActionSheet({
  visible,
  log,
  onClose,
  onDelete,
  onEdit
}: FoodLogActionSheetProps) {
  const insets = useSafeAreaInsets();

  if (!visible || !log) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <View
          style={[styles.sheet, { paddingBottom: Math.max(24, insets.bottom) }]}
          onStartShouldSetResponder={() => true}
        >
          <View style={styles.handleBar} />

          <Text style={styles.logTitle} numberOfLines={1}>
            {log.name || log.food_name || 'Logged Item'}
          </Text>
          <Text style={styles.logSubtitle}>
            {log.calories} kcal • P: {log.protein}g • C: {log.carbs}g • F: {log.fat}g
          </Text>

          {onEdit && (
            <TouchableOpacity
              style={styles.actionRow}
              onPress={() => {
                onClose();
                onEdit(log);
              }}
            >
              <Feather name="edit-2" size={18} color={Colors.ink} style={styles.actionIcon} />
              <Text style={styles.actionText}>Edit entry</Text>
            </TouchableOpacity>
          )}

          {onDelete && (
            <TouchableOpacity
              style={styles.actionRow}
              onPress={() => {
                onClose();
                onDelete(log);
              }}
            >
              <Feather name="trash-2" size={18} color={Colors.error} style={styles.actionIcon} />
              <Text style={[styles.actionText, { color: Colors.error }]}>Delete entry</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity style={styles.cancelRow} onPress={onClose}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </Modal>
  );
});

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end'
  },
  sheet: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: Radius.card,
    borderTopRightRadius: Radius.card,
    paddingHorizontal: Spacing.md,
    paddingTop: 12
  },
  handleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.outlineVariant,
    alignSelf: 'center',
    marginBottom: 16
  },
  logTitle: {
    ...Typography.serifDish,
    fontSize: 18,
    color: Colors.ink,
    textAlign: 'center'
  },
  logSubtitle: {
    ...Typography.sansCaption,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: Spacing.md
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderTopWidth: 0.5,
    borderTopColor: Colors.outlineVariant
  },
  actionIcon: {
    marginRight: 12
  },
  actionText: {
    ...Typography.sansBody,
    fontSize: 16,
    color: Colors.onSurface
  },
  cancelRow: {
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
    borderTopWidth: 0.5,
    borderTopColor: Colors.outlineVariant
  },
  cancelText: {
    ...Typography.sansButton,
    color: Colors.textMuted
  }
});
