import { useRef, useState } from 'react';
import { Button, StyleSheet, Text, View } from 'react-native';
import {
  makeMutable,
  useDerivedValue,
  useAnimatedReaction,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

/**
 * Repro for react-native-reanimated 4.4 regression:
 * useDerivedValue does not re-evaluate after a shared object is updated
 * via modify() inside a useAnimatedReaction.
 *
 * Affected: 4.4.0, 4.4.1 (regression between nightly 20260401 and 20260516)
 *
 * Steps:
 * 1. Run on device/simulator with 4.4.x
 * 2. Tap "Trigger" repeatedly
 * 3. Actual:   derived value lags one press behind expected on every press
 * 4. Expected: derived value matches expected on every press
 */
export default function Index() {
  const pressCount = useRef(0);
  const [expected, setExpected] = useState(0);
  const [actual, setActual] = useState(-1);

  const [state] = useState(() =>
    makeMutable({ rawValue: 0, computedValue: -1 })
  );

  // useDerivedValue registered FIRST → first in sortedMappers.
  const computedDerived = useDerivedValue(
    () => state.value.computedValue
  );

  // useAnimatedReaction registered SECOND → second in sortedMappers.
  // When rawValue changes, updates computedValue via modify().
  useAnimatedReaction(
    () => state.value.rawValue,
    (current, previous) => {
      if (current === previous) return;

      state.modify(s => {
        'worklet';
        s.computedValue = current * 10;
        return s;
      });
    }
  );

  useAnimatedReaction(
    () => computedDerived.value,
    value => {
      scheduleOnRN(setActual, value);
    }
  );

  const trigger = () => {
    pressCount.current += 1;
    const next = pressCount.current;
    setExpected(next * 10);

    state.modify(s => {
      'worklet';
      s.rawValue = next;
      return s;
    });
  };

  const started = pressCount.current > 0;
  const isInSync = actual === expected;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>useDerivedValue + modify() repro</Text>

      <View style={styles.row}>
        <Text style={styles.label}>Expected (rawValue × 10):</Text>
        <Text style={styles.value}>{expected}</Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.label}>Actual (useDerivedValue):</Text>
        <Text style={[styles.value, started && (isInSync ? styles.ok : styles.bug)]}>
          {actual}
        </Text>
      </View>

      <Text style={[styles.verdict, started && (isInSync ? styles.ok : styles.bug)]}>
        {!started
          ? 'Press Trigger to start'
          : isInSync
            ? '✅ in sync'
            : `❌ derived value lags — got ${actual}, expected ${expected}`}
      </Text>

      <Button title="Trigger" onPress={trigger} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
    padding: 24,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 8,
    textAlign: 'center'
  },
  row: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center'
  },
  label: {
    fontSize: 14,
    color: '#666'
  },
  value: {
    fontSize: 16,
    fontWeight: '700'
  },
  verdict: {
    fontSize: 15,
    fontWeight: '600',
    marginTop: 8
  },
  ok: {
    color: 'green'
  },
  bug: {
    color: 'red'
  },
});
