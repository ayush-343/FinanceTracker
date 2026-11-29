import React from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet } from 'react-native';
import { format, parseISO } from 'date-fns';
import { Card, Chip, KButton, Symbol, useKolam, type, space } from '../ui';
import { Draft, parseAmountInput, Touched } from '../log/draft';
import { ItemCard } from '../log/multi';
import { Category } from '../types';

interface Props {
  cards: ItemCard[];
  categories: Category[];
  hues: Map<number, string>;
  symbol: string;
  saving: boolean;
  onChange: (key: string, patch: Partial<Draft>, mark: keyof Touched) => void;
  onRemove: (key: string) => void;
  onSaveAll: () => void;
}

/** One small card per spoken purchase. Nothing saves until "Save all". */
export const VoiceItemCards = ({ cards, categories, hues, symbol, saving, onChange, onRemove, onSaveAll }: Props) => {
  const { c } = useKolam();
  const noAmount = cards.some((x) => !parseAmountInput(x.draft.amount));
  const noCategory = cards.some((x) => !x.draft.categoryId);
  const missing = noAmount ? 'Add every amount' : noCategory ? 'Pick every category' : null;

  return (
    <View>
      {cards.map(({ key, draft }) => {
        const gap = !parseAmountInput(draft.amount);
        return (
          <Card key={key} style={{ marginTop: space.md }}>
            <View style={styles.top}>
              <TextInput
                value={draft.what}
                onChangeText={(v) => onChange(key, { what: v }, 'what')}
                placeholder="What was it"
                placeholderTextColor={c.muted}
                accessibilityLabel="What was it"
                style={[type.body, styles.what, { color: c.ink }]}
              />
              <Text maxFontSizeMultiplier={1.3} style={[type.money(22, '700'), { color: gap ? c.muted : c.ink }]}>{symbol}</Text>
              <TextInput
                value={draft.amount}
                onChangeText={(v) => onChange(key, { amount: v }, 'amount')}
                keyboardType="decimal-pad"
                placeholder="?"
                placeholderTextColor={c.action}
                accessibilityLabel={`Amount for ${draft.what || 'this purchase'}`}
                style={[type.money(22, '700'), styles.amount, { color: c.ink, borderBottomColor: gap ? c.action : 'transparent' }]}
              />
              <Pressable onPress={() => onRemove(key)} accessibilityRole="button" accessibilityLabel={`Remove ${draft.what || 'this purchase'}`} hitSlop={8} style={styles.remove}>
                <Symbol name="xmark" fallback="x" color={c.muted} />
              </Pressable>
            </View>
            <Text maxFontSizeMultiplier={2} style={[type.caption, { color: c.muted }]}>{format(parseISO(draft.date), 'EEE d MMM')}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {categories.map((cat) => (
                <Chip
                  key={cat.id}
                  label={cat.name}
                  hue={hues.get(cat.id)}
                  selected={draft.categoryId === cat.id}
                  onPress={() => onChange(key, { categoryId: cat.id, subcategoryId: null, categorySource: 'user' }, 'category')}
                />
              ))}
            </ScrollView>
          </Card>
        );
      })}
      <View style={{ marginHorizontal: space.lg, marginTop: space.lg }}>
        <KButton title={missing ?? `Save all ${cards.length}`} onPress={onSaveAll} disabled={!!missing} loading={saving} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  what: { flex: 1, minHeight: 44, marginRight: space.sm },
  amount: { minWidth: 48, textAlign: 'right', marginLeft: space.xs, paddingVertical: 0, borderBottomWidth: 2 },
  remove: { minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  chips: { gap: space.sm, paddingTop: space.md, paddingBottom: space.xs },
});
