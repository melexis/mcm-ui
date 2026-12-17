<script setup>
import NavBar from './components/NavBar.vue';
import FirmwareBanner from './components/FirmwareBanner.vue';
import PageFooter from './components/PageFooter.vue';
import { useSlavePowerDrawer } from './components/SlavePowerBar.vue';

const { isOpen: isPowerDrawerOpen, isActive: isPowerDrawerActive } = useSlavePowerDrawer();
</script>

<template>
  <div id="app">
    <NavBar />
    <div
      class="main"
      :class="{
        'has-power-sidebar-open': isPowerDrawerActive && isPowerDrawerOpen,
        'has-power-sidebar-closed': isPowerDrawerActive && !isPowerDrawerOpen,
      }"
    >
      <div class="container">
        <FirmwareBanner />
        <router-view />
      </div>
    </div>
    <PageFooter />
  </div>
</template>

<style>
  #app {
    font-family: 'Lato';
  }
  p.normal {
    font-weight: 300;
  }
  p.thick {
    font-weight: 700;
  }
  h1, h2, h3, h4, h5, h6, .h1, .h2, .h3, .h4, .h5, .h6 {
    font-weight: 700;
  }
  .main {
    margin-bottom: 60px;
    transition: padding-right 0.25s ease-in-out;
  }
  @media (min-width: 768px) {
    .main.has-power-sidebar-open {
      padding-right: 340px;
    }
    .main.has-power-sidebar-closed {
      padding-right: 36px;
    }
  }
</style>
