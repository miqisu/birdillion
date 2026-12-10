"use client";

import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import styles from "./GameScene.module.css";

// Scene / animation config

const SCENE_CONFIG = {
    viewport: {
        fallbackHeight: 900,
    },

    world: {
        height: 1600,
    },

    background: {
        width: "100%",
        height: 1600,
        x: 0,
        y: 0,
    },

    ocean: {
        width: "130%",
        height: 240,
        bottom: -10,
        bobAmplitude: 6,
        bobDuration: 3000,
    },

    puffin: {
        sittingWidth: 180,
        flyingWidth: 220,
        x: 50,
        startingAltitude: 185,
        bobAmplitude: 6,
        bobRotation: 3,
        bobDuration: 3000,
    },

    camera: {
        puffinScreenHeight: 0.5,
    },

    animation: {
        flightDuration: 2000,
        cameraDuration: 2000,
    },
};

// Altitude/y measured upwards from the bottom of the world
const TIERS = [
    {
        tier: 1,
        label: "Common",
        points: 15,
        altitude: 350,
    },
    {
        tier: 2,
        label: "Uncommon",
        points: 30,
        altitude: 600,
    },
    {
        tier: 3,
        label: "Rare",
        points: 50,
        altitude: 850,
    },
    {
        tier: 4,
        label: "Vagrant",
        points: 80,
        altitude: 1100,
    },
    {
        tier: 5,
        label: "One in a Birdillion",
        points: 100,
        altitude: 1350,
    },
];

interface GameSceneProps {
    isFlying: boolean;
    rarityTier: number | null;
    showTierMarkers?: boolean;
}

export default function GameScene({
    isFlying,
    rarityTier,
    showTierMarkers = true,
}: GameSceneProps) {
    const config = SCENE_CONFIG;

    // Resize window
    const [viewportHeight, setViewportHeight] = useState(
        config.viewport.fallbackHeight
    );

    useEffect(() => {
        function updateViewportHeight() {
            setViewportHeight(window.innerHeight);
        }

        updateViewportHeight();

        window.addEventListener("resize", updateViewportHeight);

        return () => {
            window.removeEventListener(
                "resize",
                updateViewportHeight
            );
        };
    }, []);

    const worldHeight = Math.max(
        config.world.height,
        viewportHeight
    );

    const activeTier = isFlying
        ? TIERS.find((tier) => tier.tier === rarityTier)
        : undefined;

    const flying = activeTier !== undefined;

    // Determine the puffin's target altitude
    const altitude =
        activeTier?.altitude ??
        config.puffin.startingAltitude;

    // Determine how far the camera should move upwards
    const cameraOffset = Math.max(
        0,
        Math.min(
            worldHeight - viewportHeight,
            altitude -
                viewportHeight *
                    config.camera.puffinScreenHeight
        )
    );

    const sceneVariables = {
        "--flight-duration":
            `${config.animation.flightDuration}ms`,

        "--camera-duration":
            `${config.animation.cameraDuration}ms`,

        "--ocean-bob":
            `${config.ocean.bobAmplitude}px`,

        "--ocean-duration":
            `${config.ocean.bobDuration}ms`,

        "--puffin-bob":
            `${config.puffin.bobAmplitude}px`,

        "--puffin-rotation":
            `${config.puffin.bobRotation}deg`,

        "--puffin-duration":
            `${config.puffin.bobDuration}ms`,
    } as CSSProperties;

    return (
        <div
            className={styles.viewport}
            style={sceneVariables}
        >
            <div
                className={styles.world}
                style={{
                    height: worldHeight,
                    transform: `translateY(${cameraOffset}px)`,
                }}
            >
                {/* Background */}
                <img
                    src="/images/game/background.png"
                    alt=""
                    draggable={false}
                    className={styles.background}
                    style={{
                        width: config.background.width,
                        height: config.background.height,
                        left: config.background.x,
                        top: config.background.y,
                    }}
                />

                {/* Rarity tier markers */}
                {showTierMarkers && TIERS.map((tier) => (
                    <div
                        key={tier.tier}
                        className={`
                            ${styles.tierMarker}
                            ${
                                activeTier?.tier === tier.tier
                                    ? styles.activeTier
                                    : ""
                            }
                        `}
                        style={{
                            bottom: tier.altitude,
                        }}
                    >
                        <span className={styles.tierLabel}>
                            {tier.label}
                        </span>

                        <span className={styles.tierPoints}>
                            {tier.points} pts
                        </span>
                    </div>
                ))}

                {/* Puffin */}
                <div
                    className={styles.puffinPosition}
                    style={{
                        left: `${config.puffin.x}%`,
                        bottom: altitude,
                    }}
                >
                    <div
                        className={
                            flying
                                ? styles.flying
                                : styles.sitting
                        }
                    >
                        <img
                            src={
                                flying
                                    ? "/images/game/puffin-flying.png"
                                    : "/images/game/puffin-sitting.png"
                            }
                            alt={
                                flying
                                    ? "Flying puffin"
                                    : "Sitting puffin"
                            }
                            draggable={false}
                            className={styles.puffinSprite}
                            style={{
                                width: flying
                                    ? config.puffin.flyingWidth
                                    : config.puffin.sittingWidth,
                            }}
                        />
                    </div>
                </div>

                {/* Foreground ocean */}
                <div
                    className={styles.oceanPosition}
                    style={{
                        width: config.ocean.width,
                        height: config.ocean.height,
                        bottom: config.ocean.bottom,
                    }}
                >
                    <img
                        src="/images/game/ocean.png"
                        alt=""
                        draggable={false}
                        className={styles.ocean}
                    />
                </div>
            </div>
        </div>
    );
}