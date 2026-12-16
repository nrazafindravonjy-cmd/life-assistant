import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { Alert, Image, Pressable, View } from 'react-native';
import { keepPhoto } from '../../lib/journal';
import { addItem, deleteRecipe, getRecipe, guessSection, Recipe, scaleLine, shoppingListId, splitQty, updateRecipe } from '../../lib/life';
import { useTheme } from '../../lib/theme';
import { Chip } from '../../ui/Chip';
import { Field, Input } from '../../ui/Field';
import { Glass } from '../../ui/Glass';
import { Screen } from '../../ui/Screen';
import { T } from '../../ui/Text';

export default function RecipeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { p } = useTheme();
  const [r, setR] = useState<Recipe | null>(null);
  const [editing, setEditing] = useState(false);
  const [serv, setServ] = useState(0);
  const [cook, setCook] = useState(false);
  const [step, setStep] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    const x = await getRecipe(db, id);
    if (!x) return router.back();
    setR(x); setServ((s) => s || x.servings || 1);
    if (x.name === 'New recipe' && !x.ingredients) setEditing(true);
  }, [db, id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  if (!r) return <Screen tabs={false}><View /></Screen>;

  const patch = (x: Partial<Recipe>) => {
    setR({ ...r, ...x });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => updateRecipe(db, id, x), 400);
  };
  const ings = r.ingredients.split('\n').map((s) => s.trim()).filter(Boolean);
  const steps = r.steps.split('\n').map((s) => s.trim()).filter(Boolean);
  const factor = r.servings ? serv / r.servings : 1;

  if (cook && steps.length) return (
    <Screen tabs={false}>
      <Pressable onPress={() => setCook(false)} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← Exit cooking mode</T></Pressable>
      <T v="label" soft>Step {step + 1} of {steps.length}</T>
      <T v="title" style={{ fontSize: 28, lineHeight: 38 }}>{steps[step]}</T>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Glass onPress={() => setStep(Math.max(0, step - 1))} style={{ flex: 1, padding: 18, alignItems: 'center' }}><T v="semibold">Back</T></Glass>
        <Glass onPress={() => (step < steps.length - 1 ? setStep(step + 1) : setCook(false))} style={{ flex: 1, padding: 18, alignItems: 'center', backgroundColor: p.accent, borderColor: p.accent }}>
          <T v="semibold" color={p.onAccent}>{step < steps.length - 1 ? 'Next' : 'Done'}</T>
        </Glass>
      </View>
    </Screen>
  );

  return (
    <Screen tabs={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T v="semibold">← Recipes</T></Pressable>
        <View style={{ flexDirection: 'row', gap: 18 }}>
          <Pressable onPress={() => patch({ favorite: r.favorite ? 0 : 1 })} hitSlop={10} accessibilityLabel="Favourite"><T v="h2" color={p.accent}>{r.favorite ? '★' : '☆'}</T></Pressable>
          <Pressable onPress={() => setEditing(!editing)} hitSlop={10}><T v="semibold" color={p.accent}>{editing ? 'Done' : 'Edit'}</T></Pressable>
        </View>
      </View>
      {r.photo ? <Image source={{ uri: r.photo }} style={{ width: '100%', height: 200, borderRadius: 24 }} /> : null}
      {editing ? (
        <Glass style={{ padding: 16, gap: 14 }}>
          <Field label="Name"><Input value={r.name} onChangeText={(name) => patch({ name })} /></Field>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Field label="Servings"><Input value={r.servings ? String(r.servings) : ''} onChangeText={(v) => { patch({ servings: Number(v) || null }); setServ(Number(v) || 1); }} keyboardType="number-pad" /></Field></View>
            <View style={{ flex: 1 }}><Field label="Minutes"><Input value={r.minutes ? String(r.minutes) : ''} onChangeText={(v) => patch({ minutes: Number(v) || null })} keyboardType="number-pad" /></Field></View>
          </View>
          <Field label="Ingredients, one per line"><Input value={r.ingredients} onChangeText={(ingredients) => patch({ ingredients })} multiline placeholder={'500 g zebu\n2 onions\n1 tbsp oil'} style={{ minHeight: 110, textAlignVertical: 'top' }} /></Field>
          <Field label="Steps, one per line"><Input value={r.steps} onChangeText={(s) => patch({ steps: s })} multiline style={{ minHeight: 140, textAlignVertical: 'top' }} /></Field>
          <Field label="Tags"><Input value={r.tags ?? ''} onChangeText={(tags) => patch({ tags })} placeholder="malagasy, quick, dinner" /></Field>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Chip label={r.photo ? 'Change photo' : 'Add photo'} onPress={async () => { const x = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 }); if (!x.canceled) patch({ photo: await keepPhoto(x.assets[0].uri) }); }} />
            <Chip label="Delete recipe" onPress={() => Alert.alert('Delete recipe?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await deleteRecipe(db, id); router.back(); } }])} />
          </View>
        </Glass>
      ) : (
        <>
          <T v="hero">{r.name}</T>
          <T v="label" soft>{[r.minutes && `${r.minutes} min`, r.tags].filter(Boolean).join(' · ')}</T>
          <Glass style={{ padding: 16, gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <T v="semibold">Ingredients</T>
              {r.servings ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Pressable onPress={() => setServ(Math.max(1, serv - 1))} hitSlop={10}><T v="h2">−</T></Pressable>
                  <T v="label">{serv} servings</T>
                  <Pressable onPress={() => setServ(serv + 1)} hitSlop={10}><T v="h2">+</T></Pressable>
                </View>
              ) : null}
            </View>
            {ings.map((l, i) => <T key={i}>• {scaleLine(l, factor)}</T>)}
            {ings.length > 0 && <Chip label="Add all to shopping list" onPress={async () => {
              const lid = await shoppingListId(db);
              for (const l of ings) { const s = splitQty(scaleLine(l, factor)); await addItem(db, lid, s.text, s.qty, guessSection(s.text)); }
              Alert.alert('Added', `${ings.length} items added to your shopping list.`);
            }} />}
          </Glass>
          <Glass style={{ padding: 16, gap: 10 }}>
            <T v="semibold">Steps</T>
            {steps.map((s, i) => <View key={i} style={{ flexDirection: 'row', gap: 10 }}><T v="semibold" color={p.accent}>{i + 1}</T><T style={{ flex: 1 }}>{s}</T></View>)}
            {steps.length > 0 && <Chip label="Start cooking mode" on onPress={() => { setStep(0); setCook(true); }} />}
          </Glass>
        </>
      )}
    </Screen>
  );
}
