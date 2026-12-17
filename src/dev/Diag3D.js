// Test builds only (EXPO_PUBLIC_DIAG_3D=1, made by the "Android 3D check"
// workflow): opens the 3D views one after another with no sign-in and writes
// each step to the Android log ("DIAG3D", tag ReactNativeJS). A native crash
// kills the app with no JavaScript error, so the last step in the log and the
// crash trace after it show where it happens.
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { Canvas, useFrame } from '../three/r3f';
import Specimen from '../screens/learn/Specimen';

const log = (...a) => console.log('DIAG3D', ...a);

function Box() {
  const ref = useRef(null);
  const frames = useRef(0);
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += delta;
    frames.current += 1;
    if (frames.current % 60 === 0) log('cube frames', frames.current);
  });
  return (
    <mesh ref={ref}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#22aa66" />
    </mesh>
  );
}

function Cube() {
  return (
    <Canvas
      style={{ flex: 1 }}
      frameloop="always"
      onCreated={({ gl }) => {
        const c = gl.getContext();
        log('cube context created', 'webgl2', !!gl.capabilities?.isWebGL2, 'version', c.getParameter(c.VERSION), 'renderer', c.getParameter(c.RENDERER));
      }}
    >
      <ambientLight intensity={0.6} />
      <directionalLight position={[2, 3, 4]} />
      <Box />
    </Canvas>
  );
}

const Stack = createStackNavigator();

function Model({ unitId }) {
  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Specimen" component={Specimen} initialParams={{ unitId }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

// each step: [name, what it shows, seconds]; the blank steps remove the GL view
// (removing a GL view was the cause of an earlier crash)
const STEPS = [
  ['cube', 'cube', 20],
  ['blank after cube', null, 4],
  ['cell model', 'cell', 30],
  ['blank after cell', null, 4],
  ['heart model (downloaded)', 'transport', 45],
  ['blank after heart', null, 4],
];

export default function Diag3D() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const s = STEPS[step];
    if (!s) {
      log('ALL STEPS DONE');
      return undefined;
    }
    log('step', step, 'start', s[0]);
    const t = setTimeout(() => {
      log('step', step, 'end', s[0]);
      setStep(step + 1);
    }, s[2] * 1000);
    return () => clearTimeout(t);
  }, [step]);
  const s = STEPS[step];
  return (
    <View style={{ flex: 1, backgroundColor: '#fff', paddingTop: 40 }}>
      <Text style={{ padding: 12, fontSize: 16 }}>{s ? `3D check, step ${step + 1}: ${s[0]}` : '3D check: all steps done'}</Text>
      <View style={{ flex: 1 }}>{s?.[1] === 'cube' ? <Cube /> : s?.[1] ? <Model key={s[1]} unitId={s[1]} /> : null}</View>
    </View>
  );
}
